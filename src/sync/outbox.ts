export type OutboxItem = {
  id: string;
  table: string;
  payload: Record<string, unknown>;
  attempts: number;
  nextAttemptAt: number;
  createdAt: number;
};

export interface OutboxStore {
  load(): Promise<OutboxItem[]>;
  save(items: OutboxItem[]): Promise<void>;
}

export type UploadResult = 'ok' | 'duplicate' | 'retry' | 'reject';
export type Uploader = (item: OutboxItem) => Promise<UploadResult>;

/** `waiting` counts rows still queued after the flush: not due yet, retried, or past the batch. */
export type FlushResult = { sent: number; retried: number; rejected: number; waiting: number };

export type OutboxOptions = {
  now?: () => number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  batchSize?: number;
  onReject?: (item: OutboxItem) => void;
};

const copy = (items: OutboxItem[]): OutboxItem[] => items.map((i) => ({ ...i, payload: { ...i.payload } }));

export function memoryStore(initial: OutboxItem[] = []): OutboxStore {
  let items = copy(initial);
  return {
    load: async () => copy(items),
    save: async (next) => {
      items = copy(next);
    },
  };
}

export class Outbox {
  private readonly store: OutboxStore;
  private readonly upload: Uploader;
  private readonly now: () => number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly batchSize: number;
  private readonly onReject?: (item: OutboxItem) => void;
  private tail: Promise<unknown> = Promise.resolve();
  private running: Promise<FlushResult> | null = null;
  // Bumped when a payload changes, so a flush can tell a row was replaced while it was uploading.
  private readonly edits = new Map<string, number>();

  constructor(store: OutboxStore, upload: Uploader, opts: OutboxOptions = {}) {
    this.store = store;
    this.upload = upload;
    this.now = opts.now ?? (() => Date.now());
    this.baseDelayMs = opts.baseDelayMs ?? 5_000;
    this.maxDelayMs = opts.maxDelayMs ?? 30 * 60_000;
    this.batchSize = opts.batchSize ?? 20;
    this.onReject = opts.onReject;
  }

  async enqueue(table: string, payload: Record<string, unknown>, id: string): Promise<void> {
    const now = this.now();
    await this.update((items) => {
      this.edits.set(id, (this.edits.get(id) ?? 0) + 1);
      return items.some((i) => i.id === id)
        ? items.map((i) => (i.id === id ? { ...i, payload } : i))
        : [...items, { id, table, payload, attempts: 0, nextAttemptAt: now, createdAt: now }];
    });
  }

  flush(): Promise<FlushResult> {
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  async pending(): Promise<number> {
    return (await this.locked(() => this.store.load())).length;
  }

  private async run(): Promise<FlushResult> {
    const counts = { sent: 0, retried: 0, rejected: 0 };
    const now = this.now();
    const due = await this.locked(async () =>
      (await this.store.load())
        .filter((i) => i.nextAttemptAt <= now)
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(0, this.batchSize)
        .map((item) => ({ item, edit: this.edits.get(item.id) })),
    );
    for (const { item, edit } of due) {
      const result = await this.attempt(item);
      const outcome = result === 'ok' || result === 'duplicate' ? 'sent' : result === 'reject' ? 'rejected' : 'retried';
      if (outcome === 'rejected') this.report(item);
      await this.update((items) => {
        if (outcome === 'retried') return items.map((i) => (i.id === item.id ? this.backoff(i) : i));
        if (this.edits.get(item.id) !== edit) return items; // a newer payload arrived mid-upload and still has to go
        this.edits.delete(item.id);
        return items.filter((i) => i.id !== item.id);
      });
      counts[outcome]++;
    }
    return { ...counts, waiting: await this.pending() };
  }

  private async attempt(item: OutboxItem): Promise<UploadResult> {
    try {
      return await this.upload(item);
    } catch {
      return 'retry';
    }
  }

  private report(item: OutboxItem): void {
    try {
      this.onReject?.(item);
    } catch {
      // a failing reporter must not stall the rest of the queue
    }
  }

  private backoff(item: OutboxItem): OutboxItem {
    const attempts = item.attempts + 1;
    const delay = Math.min(this.baseDelayMs * 2 ** (attempts - 1), this.maxDelayMs);
    return { ...item, attempts, nextAttemptAt: this.now() + delay };
  }

  // Store reads and writes run one at a time, so an enqueue during a flush is never overwritten.
  private locked<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.tail.then(fn);
    this.tail = run.catch(() => undefined);
    return run;
  }

  private update(change: (items: OutboxItem[]) => OutboxItem[]): Promise<void> {
    return this.locked(async () => this.store.save(change(await this.store.load())));
  }
}

export function postgrestUploader(opts: {
  baseUrl: string;
  apiKey: string;
  getAccessToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}): Uploader {
  const send = opts.fetchImpl ?? fetch;
  const base = opts.baseUrl.replace(/\/+$/, '');
  return async (item) => {
    const token = await opts.getAccessToken();
    if (!token) return 'retry';
    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await send(`${base}/rest/v1/${encodeURIComponent(item.table)}`, {
        method: 'POST',
        headers: {
          apikey: opts.apiKey,
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          prefer: 'return=minimal',
        },
        // id last, so a stray id inside the payload can never break idempotency
        body: JSON.stringify({ ...item.payload, id: item.id }),
      });
    } catch {
      return 'retry';
    }
    if (res.status >= 200 && res.status < 300) return 'ok';
    // 23503 is a foreign-key miss (the parent row has not synced yet), not a duplicate
    if (res.status === 409) return (await pgErrorCode(res)) === '23503' ? 'retry' : 'duplicate';
    if (res.status === 400 || res.status === 404 || res.status === 422) return 'reject';
    // 401/403 (token may refresh), 408, 429, 5xx and anything unexpected: keep the row
    return 'retry';
  };
}

// Reads only the Postgres error code; the body can echo row data, so nothing else leaves here.
async function pgErrorCode(res: { json(): Promise<unknown> }): Promise<string | undefined> {
  try {
    const body = await res.json();
    return typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
      ? body.code
      : undefined;
  } catch {
    return undefined;
  }
}
