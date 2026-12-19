// Tries providers in order (free cloud → second free cloud → on-device) with a
// timeout each. A circuit breaker skips a provider that keeps failing, so a
// dead provider costs one timeout, not one per turn. Every call reports which
// path it took, for the per-turn trace.

export type Provider<I, O> = {
  name: string;
  run: (input: I, signal: AbortSignal) => Promise<O>;
};

export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;

  constructor(
    private readonly threshold = 3,
    private readonly cooldownMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** Closed, or open long enough that one trial request is allowed. */
  canTry(): boolean {
    if (this.openedAt === null) return true;
    return this.now() - this.openedAt >= this.cooldownMs;
  }

  success(): void {
    this.failures = 0;
    this.openedAt = null;
  }

  failure(): void {
    this.failures += 1;
    if (this.failures >= this.threshold) this.openedAt = this.now();
  }

  get state(): 'closed' | 'open' | 'half-open' {
    if (this.openedAt === null) return 'closed';
    return this.canTry() ? 'half-open' : 'open';
  }
}

export type Attempt = { provider: string; ok: boolean; ms: number; error?: string; skipped?: boolean };

export class AllProvidersFailed extends Error {
  constructor(readonly attempts: Attempt[]) {
    super(`All providers failed: ${attempts.map((a) => `${a.provider}(${a.error ?? 'skipped'})`).join(', ')}`);
  }
}

export type Chain<I, O> = {
  run: (input: I) => Promise<{ output: O; provider: string; attempts: Attempt[] }>;
  breakers: Map<string, CircuitBreaker>;
};

export function makeChain<I, O>(
  providers: Provider<I, O>[],
  opts: { timeoutMs: number; now?: () => number; threshold?: number; cooldownMs?: number },
): Chain<I, O> {
  const now = opts.now ?? Date.now;
  const breakers = new Map(providers.map((p) => [p.name, new CircuitBreaker(opts.threshold, opts.cooldownMs, now)]));

  async function run(input: I) {
    const attempts: Attempt[] = [];
    for (const [i, p] of providers.entries()) {
      const breaker = breakers.get(p.name)!;
      const isLast = i === providers.length - 1;
      // The last provider (on-device) is always tried: it is the floor.
      if (!breaker.canTry() && !isLast) {
        attempts.push({ provider: p.name, ok: false, ms: 0, skipped: true });
        continue;
      }
      const started = now();
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const output = await Promise.race([
          p.run(input, controller.signal),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              controller.abort();
              reject(new Error('timeout'));
            }, opts.timeoutMs);
          }),
        ]);
        breaker.success();
        attempts.push({ provider: p.name, ok: true, ms: now() - started });
        return { output, provider: p.name, attempts };
      } catch (e) {
        breaker.failure();
        attempts.push({ provider: p.name, ok: false, ms: now() - started, error: e instanceof Error ? e.message : String(e) });
      } finally {
        clearTimeout(timer);
      }
    }
    throw new AllProvidersFailed(attempts);
  }

  return { run, breakers };
}
