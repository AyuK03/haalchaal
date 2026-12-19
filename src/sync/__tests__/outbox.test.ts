import {
  memoryStore,
  Outbox,
  postgrestUploader,
  type OutboxItem,
  type OutboxStore,
  type UploadResult,
} from '../outbox';

const T0 = 1_700_000_000_000;

function clock() {
  let t = T0;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

function row(id: string, createdAt: number, nextAttemptAt = 0): OutboxItem {
  return { id, table: 'mood_logs', payload: { mood: id }, attempts: 0, nextAttemptAt, createdAt };
}

function gate() {
  let open = (): void => undefined;
  const shut = new Promise<void>((resolve) => {
    open = () => resolve();
  });
  return { shut, open: () => open() };
}

function spyStore(initial: OutboxItem[]) {
  const inner = memoryStore(initial);
  const saves: string[][] = [];
  const store: OutboxStore = {
    load: () => inner.load(),
    save: async (items) => {
      saves.push(items.map((i) => i.id));
      await inner.save(items);
    },
  };
  return { store, saves };
}

const ok = async (): Promise<UploadResult> => 'ok';

describe('Outbox', () => {
  it('sends due rows oldest first and leaves rows that are not due yet', async () => {
    const c = clock();
    const sent: string[] = [];
    const upload = async (item: OutboxItem): Promise<UploadResult> => {
      sent.push(item.id);
      return 'ok';
    };
    const box = new Outbox(memoryStore([row('b', 20), row('later', 5, T0 + 60_000), row('a', 10)]), upload, {
      now: c.now,
    });
    expect(await box.flush()).toEqual({ sent: 2, retried: 0, rejected: 0, waiting: 1 });
    expect(sent).toEqual(['a', 'b']);
    c.advance(60_000);
    expect(await box.flush()).toEqual({ sent: 1, retried: 0, rejected: 0, waiting: 0 });
    expect(sent).toEqual(['a', 'b', 'later']);
  });

  it('sends at most one batch per flush', async () => {
    const box = new Outbox(memoryStore([row('a', 1), row('b', 2), row('c', 3)]), ok, {
      now: clock().now,
      batchSize: 2,
    });
    expect(await box.flush()).toEqual({ sent: 2, retried: 0, rejected: 0, waiting: 1 });
    expect(await box.flush()).toEqual({ sent: 1, retried: 0, rejected: 0, waiting: 0 });
  });

  it('backs off exponentially and caps the wait', async () => {
    const c = clock();
    const store = memoryStore();
    const upload = jest.fn(async (): Promise<UploadResult> => 'retry');
    const box = new Outbox(store, upload, { now: c.now, baseDelayMs: 1_000, maxDelayMs: 8_000 });
    await box.enqueue('mood_logs', { mood: 'low' }, 'x');
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) {
      expect(await box.flush()).toEqual({ sent: 0, retried: 1, rejected: 0, waiting: 1 });
      const [queued] = await store.load();
      waits.push(queued.nextAttemptAt - c.now());
      expect(await box.flush()).toEqual({ sent: 0, retried: 0, rejected: 0, waiting: 1 });
      c.advance(waits[i]);
    }
    expect(waits).toEqual([1_000, 2_000, 4_000, 8_000, 8_000, 8_000]);
    expect(upload).toHaveBeenCalledTimes(6);
    expect((await store.load())[0].attempts).toBe(6);
  });

  it('never drops a row, however many times the upload fails', async () => {
    const c = clock();
    const store = memoryStore();
    let online = false;
    let calls = 0;
    const upload = jest.fn(async (_item: OutboxItem): Promise<UploadResult> => {
      if (online) return 'ok';
      if (++calls % 2) throw new Error('offline');
      return 'retry';
    });
    const box = new Outbox(store, upload, { now: c.now, baseDelayMs: 10, maxDelayMs: 1_000 });
    const payload = { medicine: 'BP tablet', status: 'taken' };
    await box.enqueue('med_logs', payload, 'm1');
    for (let i = 0; i < 200; i++) {
      await box.flush();
      c.advance(1_000);
    }
    expect(await store.load()).toEqual([expect.objectContaining({ id: 'm1', attempts: 200, payload })]);
    online = true;
    expect(await box.flush()).toEqual({ sent: 1, retried: 0, rejected: 0, waiting: 0 });
    expect(upload).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'm1', table: 'med_logs', payload }));
  });

  it('counts a duplicate as sent: the server already has the row', async () => {
    const box = new Outbox(memoryStore([row('a', 1)]), async () => 'duplicate', { now: clock().now });
    expect(await box.flush()).toEqual({ sent: 1, retried: 0, rejected: 0, waiting: 0 });
    expect(await box.pending()).toBe(0);
  });

  it('drops a permanently invalid row and reports it', async () => {
    const onReject = jest.fn();
    const box = new Outbox(
      memoryStore([row('a', 1), row('b', 2)]),
      async (item) => (item.id === 'a' ? 'reject' : 'ok'),
      { now: clock().now, onReject },
    );
    expect(await box.flush()).toEqual({ sent: 1, retried: 0, rejected: 1, waiting: 0 });
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });

  it('treats an uploader that throws as a retry', async () => {
    const store = memoryStore([row('a', 1)]);
    const box = new Outbox(
      store,
      async () => {
        throw new Error('socket hang up');
      },
      { now: clock().now },
    );
    expect(await box.flush()).toEqual({ sent: 0, retried: 1, rejected: 0, waiting: 1 });
    expect((await store.load())[0].attempts).toBe(1);
  });

  it('runs one flush at a time: a second call joins the first', async () => {
    const g = gate();
    const upload = jest.fn(async (): Promise<UploadResult> => {
      await g.shut;
      return 'ok';
    });
    const box = new Outbox(memoryStore([row('a', 1)]), upload, { now: clock().now });
    const first = box.flush();
    const second = box.flush();
    expect(second).toBe(first);
    g.open();
    expect(await first).toEqual({ sent: 1, retried: 0, rejected: 0, waiting: 0 });
    expect(upload).toHaveBeenCalledTimes(1);
    const third = box.flush();
    expect(third).not.toBe(first);
    await third;
  });

  it('persists after every item, so a crash mid-flush loses nothing', async () => {
    const { store, saves } = spyStore([row('a', 1), row('b', 2), row('c', 3)]);
    const reachedB = gate();
    const never = gate();
    const dying = async (item: OutboxItem): Promise<UploadResult> => {
      if (item.id === 'b') {
        reachedB.open();
        await never.shut;
      }
      return 'ok';
    };
    void new Outbox(store, dying, { now: clock().now }).flush();
    await reachedB.shut;
    expect(saves).toEqual([['b', 'c']]);

    const restarted = new Outbox(store, ok, { now: clock().now });
    expect(await restarted.pending()).toBe(2);
    expect(await restarted.flush()).toEqual({ sent: 2, retried: 0, rejected: 0, waiting: 0 });
    expect(saves).toEqual([['b', 'c'], ['c'], []]);
  });

  it('keeps rows enqueued while a flush is uploading', async () => {
    const g = gate();
    const sent: string[] = [];
    const upload = async (item: OutboxItem): Promise<UploadResult> => {
      sent.push(item.id);
      await g.shut;
      return 'ok';
    };
    const box = new Outbox(memoryStore([row('a', 1)]), upload, { now: clock().now });
    const flushing = box.flush();
    await box.enqueue('mood_logs', { mood: 'good' }, 'b');
    g.open();
    expect(await flushing).toEqual({ sent: 1, retried: 0, rejected: 0, waiting: 1 });
    expect(sent).toEqual(['a']);
    expect(await box.pending()).toBe(1);
  });

  it('lets the latest payload win for a queued id', async () => {
    const upload = jest.fn(ok);
    const box = new Outbox(memoryStore(), upload, { now: clock().now });
    await box.enqueue('mood_logs', { mood: 'okay' }, 'x');
    await box.enqueue('mood_logs', { mood: 'low' }, 'x');
    expect(await box.pending()).toBe(1);
    await box.flush();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({ id: 'x', payload: { mood: 'low' } }));
  });

  it('keeps a payload that was replaced while its older version uploaded', async () => {
    const started = gate();
    const g = gate();
    const payloads: unknown[] = [];
    const upload = async (item: OutboxItem): Promise<UploadResult> => {
      payloads.push(item.payload);
      started.open();
      await g.shut;
      return 'ok';
    };
    const box = new Outbox(memoryStore(), upload, { now: clock().now });
    await box.enqueue('mood_logs', { mood: 'okay' }, 'x');
    const flushing = box.flush();
    await started.shut;
    await box.enqueue('mood_logs', { mood: 'low' }, 'x');
    g.open();
    expect(await flushing).toEqual({ sent: 1, retried: 0, rejected: 0, waiting: 1 });
    expect(await box.flush()).toEqual({ sent: 1, retried: 0, rejected: 0, waiting: 0 });
    expect(payloads).toEqual([{ mood: 'okay' }, { mood: 'low' }]);
  });
});

type FetchArgs = Parameters<typeof fetch>;

function fakeFetch(reply: { status: number; body?: unknown } | Error) {
  const calls: { url: string; init: FetchArgs[1] }[] = [];
  const impl = async (input: FetchArgs[0], init?: FetchArgs[1]) => {
    calls.push({ url: String(input), init });
    if (reply instanceof Error) throw reply;
    return { status: reply.status, json: async () => reply.body } as unknown as Awaited<ReturnType<typeof fetch>>;
  };
  return { impl: impl as typeof fetch, calls };
}

const uploader = (fetchImpl: typeof fetch) =>
  postgrestUploader({ baseUrl: 'https://proj.supabase.co/', apiKey: 'pub-key', getAccessToken: async () => 'tok', fetchImpl });

const moodRow: OutboxItem = {
  id: 'r1',
  table: 'mood_logs',
  payload: { mood: 'good', id: 'spoofed' },
  attempts: 0,
  nextAttemptAt: 0,
  createdAt: 0,
};

describe('postgrestUploader', () => {
  it('posts the row with the key, the session token and a minimal reply', async () => {
    const f = fakeFetch({ status: 201 });
    expect(await uploader(f.impl)(moodRow)).toBe('ok');
    expect(f.calls).toHaveLength(1);
    const { url, init } = f.calls[0];
    expect(url).toBe('https://proj.supabase.co/rest/v1/mood_logs');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      apikey: 'pub-key',
      authorization: 'Bearer tok',
      'content-type': 'application/json',
      prefer: 'return=minimal',
    });
    expect(JSON.parse(String(init?.body))).toEqual({ id: 'r1', mood: 'good' });
  });

  it.each([
    [200, 'ok'],
    [201, 'ok'],
    [204, 'ok'],
    [409, 'duplicate'],
    [401, 'retry'],
    [403, 'retry'],
    [400, 'reject'],
    [404, 'reject'],
    [422, 'reject'],
    [408, 'retry'],
    [429, 'retry'],
    [500, 'retry'],
    [502, 'retry'],
    [503, 'retry'],
  ] as const)('maps HTTP %i to %s', async (status, expected) => {
    const body = status === 409 ? { code: '23505' } : { message: 'private row text' };
    expect(await uploader(fakeFetch({ status, body }).impl)(moodRow)).toBe(expected);
  });

  it('retries a 409 caused by a parent row that has not synced yet', async () => {
    expect(await uploader(fakeFetch({ status: 409, body: { code: '23503' } }).impl)(moodRow)).toBe('retry');
  });

  it('retries on a network error', async () => {
    expect(await uploader(fakeFetch(new Error('Network request failed')).impl)(moodRow)).toBe('retry');
  });

  it('waits for a token before sending anything', async () => {
    const f = fakeFetch({ status: 201 });
    const upload = postgrestUploader({
      baseUrl: 'https://proj.supabase.co',
      apiKey: 'pub-key',
      getAccessToken: async () => null,
      fetchImpl: f.impl,
    });
    expect(await upload(moodRow)).toBe('retry');
    expect(f.calls).toHaveLength(0);
  });
});
