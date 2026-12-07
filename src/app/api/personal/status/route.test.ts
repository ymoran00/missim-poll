import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPersonalId } from "@/lib/personal-id";
import { hashVisitorId } from "@/lib/voter";

const SECRET = "test-voter-secret";

const mocks = vi.hoisted(() => ({
  getRedis: vi.fn<() => object | null>(() => ({})),
  getRound: vi.fn(async (): Promise<{ questionId: "q1" | "q2"; endsAt: number } | null> => null),
  hasVoted: vi.fn(async () => false),
}));

vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  getRedis: mocks.getRedis,
}));
vi.mock("@/lib/round", () => ({ getRound: mocks.getRound }));
vi.mock("@/lib/ballot", () => ({ hasVoted: mocks.hasVoted }));

const { GET } = await import("./route");

const id = createPersonalId(SECRET);

function status(personalId = id) {
  const url = new URL("http://localhost/api/personal/status");
  if (personalId) url.searchParams.set("id", personalId);
  return GET(new Request(url));
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.VOTER_HASH_SECRET = SECRET;
  mocks.getRedis.mockReturnValue({});
  mocks.getRound.mockResolvedValue(null);
  mocks.hasVoted.mockResolvedValue(false);
});

describe("GET /api/personal/status", () => {
  it("rejects a missing or inauthentic id before looking for a round", async () => {
    expect(await (await status("")).json()).toEqual({ state: "invalid" });
    expect(await (await status(id.slice(0, 7) + (id[7] === "A" ? "B" : "A"))).json()).toEqual({
      state: "invalid",
    });
    expect(mocks.getRound).not.toHaveBeenCalled();
  });

  it("is idle when no minute is running", async () => {
    expect(await (await status()).json()).toEqual({ state: "idle" });
  });

  it("returns the active survey until this id has voted", async () => {
    mocks.getRound.mockResolvedValue({ questionId: "q1", endsAt: 5_000 });
    const response = await status();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      state: "open",
      questionId: "q1",
      title: "הצבעה בקטגוריית יחידים",
      endsAt: 5_000,
    });
    expect(mocks.hasVoted).toHaveBeenCalledWith("q1", hashVisitorId(id, SECRET));
  });

  it("reports a personal id that already voted in the running minute", async () => {
    mocks.getRound.mockResolvedValue({ questionId: "q2", endsAt: 9_000 });
    mocks.hasVoted.mockResolvedValue(true);
    expect(await (await status()).json()).toEqual({ state: "voted", questionId: "q2", endsAt: 9_000 });
  });

  it("returns 503 when Redis is not configured for a well-formed id", async () => {
    mocks.getRedis.mockReturnValue(null);
    expect((await status()).status).toBe(503);
  });
});
