import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionId } from "@/config/questions";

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
    hget: async (key: string, field: string) => hashes.get(key)?.[field] ?? null,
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
    // Mirrors CAST_VOTE_SCRIPT: matching ballot token, running minute, then one row per voter hash.
    // The hash insert finishes before the first await so overlapping calls cannot both win.
    eval: vi.fn(async (_script: string, keys: string[], args: string[]) => {
      if (strings.get(keys[0]) !== args[0]) return 0;
      const now = Number(args[2]);
      const round = strings.get(keys[2]);
      if (!round) return -1;
      const [questionId, , ends] = round.split("|");
      if (questionId !== args[4] || Number(ends) <= now) return -1;
      const voters = hashes.get(keys[3]) ?? {};
      if (Object.prototype.hasOwnProperty.call(voters, args[3])) return -2;
      voters[args[3]] = args[1];
      hashes.set(keys[3], voters);
      await redis.hincrby(keys[1], args[1], 1);
      return 1;
    }),
  };

  return { redis, strings, hashes };
});

vi.mock("@/lib/redis", () => ({ getRedis: () => fake.redis }));

const { castVote, getBallotToken, getTotalVotes, getVoteCounts, hasVoted, rotateBallotToken } = await import(
  "./ballot"
);

function openVoting(questionId: QuestionId, endsAt = Date.now() + 60_000) {
  fake.strings.set("voting:round", `${questionId}|${Date.now()}|${endsAt}`);
}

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
  it("counts a first vote cast with the current token while the minute is running", async () => {
    openVoting("q1");
    const token = await getBallotToken();
    expect(await castVote("q1", "ashdod", token, "hash-a")).toBe("counted");
    expect(await getVoteCounts("q1", ["ashdod", "jerusalem"])).toEqual({ ashdod: 1, jerusalem: 0 });
    expect(await hasVoted("q1", "hash-a")).toBe(true);
  });

  it("rejects a second vote with the same personal id", async () => {
    openVoting("q1");
    const token = await getBallotToken();
    expect(await castVote("q1", "ashdod", token, "hash-a")).toBe("counted");
    expect(await castVote("q1", "jerusalem", token, "hash-a")).toBe("duplicate");
    expect(await getVoteCounts("q1", ["ashdod", "jerusalem"])).toEqual({ ashdod: 1, jerusalem: 0 });
  });

  it("lets two different personal ids vote on the same poll", async () => {
    openVoting("q1");
    const token = await getBallotToken();
    expect(await castVote("q1", "ashdod", token, "hash-a")).toBe("counted");
    expect(await castVote("q1", "jerusalem", token, "hash-b")).toBe("counted");
    expect(await getVoteCounts("q1", ["ashdod", "jerusalem"])).toEqual({ ashdod: 1, jerusalem: 1 });
  });

  it("accepts only one of two simultaneous votes with the same personal id", async () => {
    openVoting("q1");
    const token = await getBallotToken();
    const [first, second] = await Promise.all([
      castVote("q1", "ashdod", token, "hash-a"),
      castVote("q1", "jerusalem", token, "hash-a"),
    ]);

    expect([first, second].sort()).toEqual(["counted", "duplicate"]);
    expect(await getTotalVotes("q1")).toBe(1);
  });

  it("drops a vote before the minute starts and does not record the voter", async () => {
    const token = await getBallotToken();
    expect(await castVote("q1", "ashdod", token, "hash-a")).toBe("closed");
    expect(await getTotalVotes("q1")).toBe(0);
    expect(await hasVoted("q1", "hash-a")).toBe(false);

    openVoting("q1");
    expect(await castVote("q1", "ashdod", token, "hash-a")).toBe("counted");
  });

  it("drops a vote for a category that is not the running round", async () => {
    openVoting("q2");
    const token = await getBallotToken();
    expect(await castVote("q1", "ashdod", token, "hash-a")).toBe("closed");
    expect(await getTotalVotes("q1")).toBe(0);
  });

  it("drops a vote after the server-side minute has closed", async () => {
    openVoting("q1", Date.now() - 1);
    const token = await getBallotToken();
    expect(await castVote("q1", "ashdod", token, "hash-a")).toBe("closed");
    expect(await getTotalVotes("q1")).toBe(0);
    expect(await hasVoted("q1", "hash-a")).toBe(false);
  });

  it("drops a vote whose token was rotated away mid-request", async () => {
    openVoting("q1");
    const stale = await getBallotToken();
    await rotateBallotToken();
    expect(await castVote("q1", "ashdod", stale, "hash-a")).toBe("stale");
    expect(await getTotalVotes("q1")).toBe(0);
  });
});

describe("rotateBallotToken", () => {
  it("clears votes, the minute, and the old viewer keys, then issues a new token", async () => {
    openVoting("q1");
    fake.strings.set("voting:opened:q1", "1");
    fake.strings.set("voting:opened:q2", "1");
    fake.strings.set("voting:open:q1", "leftover");
    fake.strings.set("voting:viewer:q2", "leftover");
    const before = await getBallotToken();
    await castVote("q1", "ashdod", before, "hash-a");
    openVoting("q2");
    await castVote("q2", "ta_center", before, "hash-a");

    const after = await rotateBallotToken();

    expect(after).not.toBe(before);
    expect(await getBallotToken()).toBe(after);
    expect(await getTotalVotes("q1")).toBe(0);
    expect(await getTotalVotes("q2")).toBe(0);
    expect(fake.hashes.has("voters:q1")).toBe(false);
    expect(fake.hashes.has("voters:q2")).toBe(false);
    expect(fake.strings.has("voting:round")).toBe(false);
    expect(fake.strings.has("voting:opened:q1")).toBe(false);
    expect(fake.strings.has("voting:opened:q2")).toBe(false);
    expect(fake.strings.has("voting:open:q1")).toBe(false);
    expect(fake.strings.has("voting:viewer:q2")).toBe(false);

    expect(await castVote("q1", "jerusalem", after, "hash-a")).toBe("closed");
    openVoting("q1");
    expect(await castVote("q1", "jerusalem", after, "hash-a")).toBe("counted");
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
