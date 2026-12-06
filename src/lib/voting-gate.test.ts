import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionId } from "@/config/questions";

const fake = vi.hoisted(() => {
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();

  function hget(key: string, field: string) {
    return hashes.get(key)?.get(field) ?? null;
  }

  function hset(key: string, field: string, value: string) {
    const hash = hashes.get(key) ?? new Map<string, string>();
    hash.set(field, value);
    hashes.set(key, hash);
  }

  function zadd(key: string, score: number, member: string) {
    const members = zsets.get(key) ?? new Map<string, number>();
    members.set(member, score);
    zsets.set(key, members);
  }

  function prune(key: string, max: number) {
    const members = zsets.get(key);
    if (!members) return;
    for (const [member, score] of members) {
      if (score <= max) members.delete(member);
    }
  }

  const redis = {
    eval: vi.fn(async (script: string, keys: string[], args: string[]) => {
      if (script.includes("ZADD")) {
        if (hget(keys[1], args[0]) !== args[1]) return 0;
        zadd(keys[0], Number(args[2]), args[0]);
        prune(keys[0], Number(args[3]));
        return 1;
      }
      if (script.includes("HINCRBY")) {
        const next = Number(hget(keys[1], args[0]) ?? 0) + 1;
        hset(keys[1], args[0], String(next));
        zsets.get(keys[0])?.delete(args[0]);
        return 1;
      }
      const existing = hget(keys[0], args[0]);
      if (existing === null) {
        hset(keys[0], args[0], "1");
        return 1;
      }
      return Number(existing);
    }),
    zremrangebyscore: async (key: string, _min: string | number, max: string | number) => {
      prune(key, Number(max));
    },
    zcard: async (key: string) => zsets.get(key)?.size ?? 0,
  };

  return { redis, hashes, zsets };
});

vi.mock("@/lib/redis", () => ({ getRedis: () => fake.redis }));

const {
  VOTING_VIEWER_TTL_MS,
  claimVotingViewer,
  isViewerId,
  isVotingOpen,
  releaseVotingViewer,
  touchVotingViewer,
} = await import("./voting-gate");

const viewerA = "a".repeat(32);
const viewerB = "b".repeat(32);
const now = 1_700_000_000_000;

beforeEach(() => {
  fake.hashes.clear();
  fake.zsets.clear();
  vi.clearAllMocks();
});

describe("isViewerId", () => {
  it("accepts a 32-character hex id", () => {
    expect(isViewerId(viewerA)).toBe(true);
    expect(isViewerId("A".repeat(32))).toBe(false);
    expect(isViewerId(`${viewerA.slice(0, 31)}`)).toBe(false);
    expect(isViewerId(`${viewerA}-`)).toBe(false);
  });
});

describe("voting viewers", () => {
  async function hold(questionId: QuestionId, viewerId: string, generation: number) {
    expect(await touchVotingViewer(questionId, viewerId, generation, now)).toBe(true);
  }

  it("stays closed until a launch screen claims and refreshes", async () => {
    expect(await isVotingOpen("q1", now)).toBe(false);
    const generation = await claimVotingViewer("q1", viewerA);
    expect(generation).toBe(1);
    expect(await isVotingOpen("q1", now)).toBe(false);
    await hold("q1", viewerA, generation ?? 0);
    expect(await isVotingOpen("q1", now)).toBe(true);
  });

  it("closes when the last screen leaves and stays open while another remains", async () => {
    const generationA = await claimVotingViewer("q1", viewerA);
    const generationB = await claimVotingViewer("q1", viewerB);
    await hold("q1", viewerA, generationA ?? 0);
    await hold("q1", viewerB, generationB ?? 0);

    await releaseVotingViewer("q1", viewerA);
    expect(await isVotingOpen("q1", now)).toBe(true);

    await releaseVotingViewer("q1", viewerB);
    expect(await isVotingOpen("q1", now)).toBe(false);
  });

  it("ignores a refresh from a screen that already left", async () => {
    const generation = await claimVotingViewer("q1", viewerA);
    await hold("q1", viewerA, generation ?? 0);
    await releaseVotingViewer("q1", viewerA);

    expect(await touchVotingViewer("q1", viewerA, generation ?? 0, now)).toBe(false);
    expect(await isVotingOpen("q1", now)).toBe(false);

    const next = await claimVotingViewer("q1", viewerA);
    expect(next).toBe((generation ?? 0) + 1);
    await hold("q1", viewerA, next ?? 0);
    expect(await isVotingOpen("q1", now)).toBe(true);
  });

  it("drops a screen that stops refreshing", async () => {
    const generation = await claimVotingViewer("q2", viewerA);
    await hold("q2", viewerA, generation ?? 0);
    expect(await isVotingOpen("q2", now + VOTING_VIEWER_TTL_MS - 1)).toBe(true);
    expect(await isVotingOpen("q2", now + VOTING_VIEWER_TTL_MS)).toBe(false);
  });

  it("keeps each question's screen separate", async () => {
    const generation = await claimVotingViewer("q1", viewerA);
    await hold("q1", viewerA, generation ?? 0);
    expect(await isVotingOpen("q2", now)).toBe(false);
  });
});
