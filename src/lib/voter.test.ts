import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const redis = {
    get: vi.fn(async (key: string) => strings.get(key) ?? null),
    set: vi.fn(async (key: string, value: string, opts?: { nx?: boolean }) => {
      if (opts?.nx && strings.has(key)) return null;
      strings.set(key, value);
      return "OK";
    }),
  };
  return { redis, strings };
});

vi.mock("@/lib/redis", () => ({ getRedis: () => fake.redis }));

const { getVoterSecret, hashVisitorId, isVisitorId } = await import("./voter");

const originalSecret = process.env.VOTER_HASH_SECRET;

beforeEach(() => {
  fake.strings.clear();
  vi.clearAllMocks();
  delete process.env.VOTER_HASH_SECRET;
});

afterEach(() => {
  if (originalSecret === undefined) delete process.env.VOTER_HASH_SECRET;
  else process.env.VOTER_HASH_SECRET = originalSecret;
});

describe("isVisitorId", () => {
  it("accepts a fingerprint-sized id and rejects missing or noisy values", () => {
    expect(isVisitorId("a".repeat(32))).toBe(true);
    expect(isVisitorId("visitor-aaa")).toBe(true);
    expect(isVisitorId("short")).toBe(false);
    expect(isVisitorId("has space")).toBe(false);
    expect(isVisitorId(`${"a".repeat(129)}`)).toBe(false);
    expect(isVisitorId(undefined)).toBe(false);
  });
});

describe("hashVisitorId", () => {
  it("is stable for one secret and hides the raw visitor id", () => {
    const secret = "server-side-secret";
    const hash = hashVisitorId("visitor-aaa", secret);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe("visitor-aaa");
    expect(hashVisitorId("visitor-aaa", secret)).toBe(hash);
    expect(hashVisitorId("visitor-bbb", secret)).not.toBe(hash);
    expect(hashVisitorId("visitor-aaa", "other-server-secret")).not.toBe(hash);
  });
});

describe("getVoterSecret", () => {
  it("uses a long environment secret without reading Redis", async () => {
    process.env.VOTER_HASH_SECRET = "a".repeat(16);
    await expect(getVoterSecret()).resolves.toBe("a".repeat(16));
    expect(fake.redis.get).not.toHaveBeenCalled();
  });

  it("stores one Redis secret when the environment secret is missing or short", async () => {
    process.env.VOTER_HASH_SECRET = "too-short";
    const first = await getVoterSecret();
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(first).not.toBe("too-short");
    expect(await getVoterSecret()).toBe(first);
    expect(fake.redis.set).toHaveBeenCalledTimes(1);
  });

  it("returns the secret another request stored first", async () => {
    fake.strings.set("voter:secret", "b".repeat(32));
    fake.redis.get.mockResolvedValueOnce(null);
    await expect(getVoterSecret()).resolves.toBe("b".repeat(32));
  });
});
