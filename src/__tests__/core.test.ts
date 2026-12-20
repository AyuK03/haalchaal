import { checkEmail, friendlyAuthError } from "@/backend/auth-text";
import { makeRedactor } from "../agent/pii";
import { lowMoodDays, medicineMissed, missedCalls } from "../alerts/rules";
import {
  AllProvidersFailed,
  CircuitBreaker,
  makeChain,
  type Provider,
} from "../inference/router";
import { decideRing, onTimeRate } from "../ring/dedupe";

describe("redactor", () => {
  const r = makeRedactor(["Kamla Devi", "Kamla", "Rohit"]);

  it("swaps names for stable tokens and numbers for placeholders", () => {
    const text = r.redact(
      "Rohit ka number 98765 43210 hai, Kamla Devi ji ka aadhaar 1234 5678 9012",
    );
    expect(text).not.toMatch(/Rohit|Kamla|98765|1234 5678/);
    expect(text).toContain("[PHONE]");
    expect(text).toContain("[ID]");
    expect(r.redact("Rohit")).toBe(r.redact("Rohit")); // same token every time
  });

  it("catches OTPs written either way round", () => {
    expect(r.redact("otp hai 482913")).not.toContain("482913");
    expect(r.redact("482913 otp aaya")).not.toContain("482913");
  });

  it("does not touch names inside other words", () => {
    expect(r.redact("Rohitash aaya tha")).toBe("Rohitash aaya tha");
  });

  it("restores names and drops echoed numbers", () => {
    const sent = r.redact("Rohit se baat hui");
    expect(r.restore(`${sent}, number [PHONE] par`)).toBe(
      "Rohit se baat hui, number par",
    );
  });
});

describe("inference chain", () => {
  const ok = (name: string, value: string): Provider<string, string> => ({
    name,
    run: async () => value,
  });
  const fail = (name: string): Provider<string, string> => ({
    name,
    run: async () => {
      throw new Error("503");
    },
  });
  const hang = (name: string): Provider<string, string> => ({
    name,
    run: () => new Promise(() => {}),
  });

  it("falls back down the chain and reports the path", async () => {
    const chain = makeChain([fail("groq"), ok("cerebras", "hi")], {
      timeoutMs: 100,
    });
    const r = await chain.run("x");
    expect(r).toMatchObject({ output: "hi", provider: "cerebras" });
    expect(r.attempts.map((a) => [a.provider, a.ok])).toEqual([
      ["groq", false],
      ["cerebras", true],
    ]);
  });

  it("times out a hung provider", async () => {
    const chain = makeChain([hang("groq"), ok("device", "local")], {
      timeoutMs: 20,
    });
    const r = await chain.run("x");
    expect(r.provider).toBe("device");
    expect(r.attempts[0].error).toBe("timeout");
  });

  it("skips a provider whose breaker is open, but always tries the last one", async () => {
    let t = 0;
    const chain = makeChain([fail("groq"), fail("device")], {
      timeoutMs: 50,
      threshold: 2,
      cooldownMs: 1000,
      now: () => t,
    });
    await expect(chain.run("x")).rejects.toBeInstanceOf(AllProvidersFailed);
    await expect(chain.run("x")).rejects.toBeInstanceOf(AllProvidersFailed);
    try {
      await chain.run("x");
    } catch (e) {
      const attempts = (e as AllProvidersFailed).attempts;
      expect(attempts[0]).toMatchObject({ provider: "groq", skipped: true });
      expect(attempts[1]).toMatchObject({ provider: "device", ok: false });
    }
    t = 1000;
    expect(chain.breakers.get("groq")!.state).toBe("half-open");
  });

  it("closes the breaker after a success", () => {
    let t = 0;
    const b = new CircuitBreaker(2, 100, () => t);
    b.failure();
    b.failure();
    expect(b.state).toBe("open");
    t = 100;
    expect(b.canTry()).toBe(true);
    b.success();
    expect(b.state).toBe("closed");
  });
});

describe("ring de-duplication", () => {
  const slot = "2026-12-20T10:30";
  const at = (min: number) => new Date(slot).getTime() + min * 60_000;

  it("rings once, whichever trigger arrives first", () => {
    expect(decideRing({ slot, source: "push", receivedAt: at(0.2) }, [])).toBe(
      "ring",
    );
    const log = [{ slot, source: "push" as const, rangAt: at(0.2) }];
    expect(
      decideRing({ slot, source: "alarm", receivedAt: at(0.5) }, log),
    ).toBe("duplicate");
  });

  it("does not ring a call that arrives very late", () => {
    expect(decideRing({ slot, source: "push", receivedAt: at(120) }, [])).toBe(
      "too_late",
    );
  });

  it("measures the on-time rate for the reliability proof", () => {
    const slots = ["2026-12-20T10:30", "2026-12-20T19:00"];
    const log = [
      {
        slot: slots[0],
        source: "alarm" as const,
        rangAt: new Date(slots[0]).getTime() + 30_000,
      },
    ];
    expect(onTimeRate(slots, log)).toBe(0.5);
  });
});

describe("day rules", () => {
  it('alerts after two missed calls in a row, but not after a "not today"', () => {
    expect(
      missedCalls([
        { slot: "2026-12-19T19:00", status: "missed" },
        { slot: "2026-12-20T10:30", status: "missed" },
      ]),
    ).toEqual({ rule: "missed_calls", count: 2 });
    expect(
      missedCalls([
        { slot: "2026-12-19T19:00", status: "declined" },
        { slot: "2026-12-20T10:30", status: "missed" },
      ]),
    ).toBeNull();
  });

  it("alerts after three low-mood days", () => {
    const d = (date: string, mood: "low" | "good") => ({ date, mood });
    expect(
      lowMoodDays([
        d("2026-12-18", "low"),
        d("2026-12-19", "low"),
        d("2026-12-20", "low"),
      ]),
    ).not.toBeNull();
    expect(
      lowMoodDays([
        d("2026-12-18", "low"),
        d("2026-12-19", "good"),
        d("2026-12-20", "low"),
      ]),
    ).toBeNull();
  });

  it("alerts when the same medicine is missed two days running", () => {
    const r = (date: string, status: "taken" | "missed") => ({
      date,
      medicine: "Metformin",
      status,
    });
    expect(
      medicineMissed([r("2026-12-19", "missed"), r("2026-12-20", "missed")]),
    ).toHaveLength(1);
    expect(
      medicineMissed([r("2026-12-19", "missed"), r("2026-12-20", "taken")]),
    ).toHaveLength(0);
    // evening dose taken after a missed morning dose: the day is not "missed"
    expect(
      medicineMissed([
        r("2026-12-19", "missed"),
        r("2026-12-20", "missed"),
        r("2026-12-20", "taken"),
      ]),
    ).toHaveLength(0);
  });
});

describe("family sign-in helpers", () => {
  it("catches incomplete and misspelt addresses before sending", () => {
    expect(checkEmail(" Ayu@Gmail.com ")).toEqual({
      ok: true,
      email: "ayu@gmail.com",
    });
    expect(checkEmail("ayu@gmail").ok).toBe(false);
    expect(checkEmail("ayu gmail.com").ok).toBe(false);
    expect(checkEmail("ayu@gmial.com")).toEqual({
      ok: false,
      message: expect.stringContaining("ayu@gmail.com"),
    });
  });

  it("explains a wrong or replaced code in plain words", () => {
    expect(
      friendlyAuthError({
        code: "otp_expired",
        message: "Token has expired or is invalid",
      }),
    ).toMatch(/newest email/);
    expect(
      friendlyAuthError(
        new Error(
          "For security purposes, you can only request this after 42 seconds.",
        ),
      ),
    ).toMatch(/wait a minute/);
  });
});
