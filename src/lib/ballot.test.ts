import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const hashes = new Map<string, Record<string, number | string>>();

  const redis = {
    get: vi.fn(async (key: string) => strings.get(key) ?? null),
    set: vi.fn(async (key: string, value: string, opts?: { nx?: boolean }) => {
      if (opts?.nx && strings.has(key)) return null;
      strings.set(key, value);
      return "OK";
    }),
    del: async (...keys: string[]) => {
      for (const key of keys) {
        strings.delete(key);
        hashes.delete(key);
      }
    },
    hincrby: async (key: string, field: string, by: number) => {
      const hash = hashes.get(key) ?? {};
      hash[field] = Number(hash[field] ?? 0) + by;
      hashes.set(key, hash);
    },
    hgetall: async (key: string) => hashes.get(key) ?? null,
    multi() {
      const ops: Array<() => Promise<unknown>> = [];
      const tx = {
        set: (key: string, value: string) => (ops.push(() => redis.set(key, value)), tx),
        del: (...keys: string[]) => (ops.push(() => redis.del(...keys)), tx),
        exec: async () => {
          for (const op of ops) await op();
          return [];
        },
      };
      return tx;
    },
    // Mirrors CAST_VOTE_SCRIPT: only count when the round token still matches.
    eval: vi.fn(async (_script: string, keys: string[], args: string[]) => {
      if (strings.get(keys[0]) !== args[0]) return 0;
      await redis.hincrby(keys[1], args[1], 1);
      return 1;
    }),
  };

  return { redis, strings, hashes };
});

vi.mock("@/lib/redis", () => ({ getRedis: () => fake.redis }));

const { castVote, getBallotToken, getTotalVotes, getVoteCounts, rotateBallotToken } = await import(
  "./ballot"
);

beforeEach(() => {
  fake.strings.clear();
  fake.hashes.clear();
  vi.clearAllMocks();
});

describe("getBallotToken", () => {
  it("creates a letter-prefixed token once and then reuses it", async () => {
    const first = await getBallotToken();
    expect(first).toMatch(/^t[0-9a-f]{12}$/);
    expect(await getBallotToken()).toBe(first);
    expect(fake.redis.set).toHaveBeenCalledTimes(1);
  });

  it("returns the token another request stored first", async () => {
    fake.strings.set("ballot:token", "twinner");
    fake.redis.get.mockResolvedValueOnce(null);
    expect(await getBallotToken()).toBe("twinner");
  });

  it("never returns the string \"null\" when the follow-up read comes back empty", async () => {
    fake.strings.set("ballot:token", "twinner");
    fake.redis.get.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    const token = await getBallotToken();
    expect(token).not.toBe("null");
    expect(token).toMatch(/^t[0-9a-f]{12}$/);
  });
});

describe("castVote", () => {
  it("counts a vote cast with the current token", async () => {
    const token = await getBallotToken();
    expect(await castVote("q1", "ashdod", token)).toBe(true);
    expect(await getVoteCounts("q1", ["ashdod", "jerusalem"])).toEqual({ ashdod: 1, jerusalem: 0 });
  });

  it("drops a vote whose token was rotated away mid-request", async () => {
    const stale = await getBallotToken();
    await rotateBallotToken();
    expect(await castVote("q1", "ashdod", stale)).toBe(false);
    expect(await getTotalVotes("q1")).toBe(0);
  });
});

describe("rotateBallotToken", () => {
  it("clears every question's votes and issues a new token", async () => {
    const before = await getBallotToken();
    await castVote("q1", "ashdod", before);
    await castVote("q2", "ta_center", before);

    const after = await rotateBallotToken();

    expect(after).not.toBe(before);
    expect(await getBallotToken()).toBe(after);
    expect(await getTotalVotes("q1")).toBe(0);
    expect(await getTotalVotes("q2")).toBe(0);
  });
});

describe("getVoteCounts", () => {
  it("treats missing, negative and garbage counts as zero", async () => {
    fake.hashes.set("votes:q1", { ashdod: "3", jerusalem: -2, ta1: "abc" });
    expect(await getVoteCounts("q1", ["ashdod", "jerusalem", "ta1"])).toEqual({
      ashdod: 3,
      jerusalem: 0,
      ta1: 0,
    });
  });
});
