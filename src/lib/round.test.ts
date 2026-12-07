import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const redis = {
    get: vi.fn(async (key: string) => strings.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      strings.set(key, value);
      return "OK";
    }),
    eval: vi.fn(async (script: string, keys: string[], args: string[]) => {
      const now = Number(args[0]);
      const question = args[1];
      const duration = Number(args[2]);
      if (script.includes('return "ended"')) {
        if (!strings.has(keys[0])) {
          const ends = now + duration;
          strings.set(keys[0], "1");
          strings.set(keys[1], `${question}|${now}|${ends}`);
          return `started|${ends}`;
        }
        const round = strings.get(keys[1]);
        if (round) {
          const [q, , ends] = round.split("|");
          if (q === question && Number(ends) > now) return `running|${ends}`;
        }
        return "ended";
      }
      const ends = now + duration;
      strings.set(keys[0], "1");
      strings.set(keys[1], `${question}|${now}|${ends}`);
      return `running|${ends}`;
    }),
  };
  return { redis, strings };
});

vi.mock("@/lib/redis", () => ({ getRedis: () => fake.redis }));

const { extendRound, getRound, openRound, ROUND_MS } = await import("./round");

beforeEach(() => {
  fake.strings.clear();
  vi.clearAllMocks();
});

describe("openRound", () => {
  it("starts a minute the first time a launch screen opens", async () => {
    const now = 1_000_000;
    const state = await openRound("q1", now);
    expect(state).toEqual({ status: "running", endsAt: now + ROUND_MS });
    expect(fake.strings.get("voting:opened:q1")).toBe("1");
    expect(fake.strings.get("voting:round")).toBe(`q1|${now}|${now + ROUND_MS}`);
  });

  it("keeps the same end time when that screen refreshes during the minute", async () => {
    const now = 1_000_000;
    await openRound("q1", now);
    const again = await openRound("q1", now + 15_000);
    expect(again).toEqual({ status: "running", endsAt: now + ROUND_MS });
  });

  it("does not restart after the minute has ended", async () => {
    const now = 1_000_000;
    await openRound("q1", now);
    expect(await openRound("q1", now + ROUND_MS)).toEqual({ status: "ended" });
    expect(fake.strings.get("voting:round")).toBe(`q1|${now}|${now + ROUND_MS}`);
  });

  it("does not restart when the screen is opened again later", async () => {
    const now = 1_000_000;
    await openRound("q1", now);
    expect(await openRound("q1", now + ROUND_MS + 5_000)).toEqual({ status: "ended" });
  });

  it("switches the active round when the other category opens for the first time", async () => {
    const now = 1_000_000;
    await openRound("q1", now);
    const next = await openRound("q2", now + 10_000);
    expect(next).toEqual({ status: "running", endsAt: now + 10_000 + ROUND_MS });
    expect(await getRound(now + 10_000)).toEqual({
      questionId: "q2",
      endsAt: now + 10_000 + ROUND_MS,
    });
    expect(await openRound("q1", now + 11_000)).toEqual({ status: "ended" });
  });
});

describe("extendRound", () => {
  it("opens another minute for the category even after the previous one ended", async () => {
    const now = 1_000_000;
    await openRound("q1", now);
    const extended = await extendRound("q1", now + ROUND_MS + 1_000);
    expect(extended).toEqual({ status: "running", endsAt: now + ROUND_MS + 1_000 + ROUND_MS });
    expect(await getRound(now + ROUND_MS + 1_000)).toEqual({
      questionId: "q1",
      endsAt: now + ROUND_MS + 1_000 + ROUND_MS,
    });
  });
});

describe("getRound", () => {
  it("returns nothing when the stored minute is already over", async () => {
    const now = 1_000_000;
    await openRound("q1", now);
    expect(await getRound(now + ROUND_MS)).toBeNull();
  });
});
