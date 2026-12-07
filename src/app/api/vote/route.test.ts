import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPersonalId } from "@/lib/personal-id";
import { hashVisitorId } from "@/lib/voter";

const SECRET = "test-voter-secret";

const mocks = vi.hoisted(() => ({
  getRedis: vi.fn<() => object | null>(() => ({})),
  getBallotToken: vi.fn(async () => "tcurrent"),
  castVote: vi.fn(async (): Promise<"counted" | "stale" | "closed" | "duplicate"> => "counted"),
}));

vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  getRedis: mocks.getRedis,
}));
vi.mock("@/lib/ballot", () => ({
  getBallotToken: mocks.getBallotToken,
  castVote: mocks.castVote,
}));

const { POST } = await import("./route");

const idA = createPersonalId(SECRET);
const idB = createPersonalId(SECRET);
const valid = { questionId: "q1", optionId: "ashdod", id: idA };

function vote(body: unknown, headers?: Record<string, string>) {
  return POST(
    new Request("http://localhost/api/vote", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.VOTER_HASH_SECRET = SECRET;
  mocks.getRedis.mockReturnValue({});
  mocks.getBallotToken.mockResolvedValue("tcurrent");
  mocks.castVote.mockResolvedValue("counted");
});

describe("POST /api/vote", () => {
  it("rejects malformed JSON, unknown options, and a personal id that does not check", async () => {
    const tampered = idA.slice(0, 7) + (idA[7] === "A" ? "B" : "A");
    expect((await vote("{not json")).status).toBe(400);
    expect((await vote({ questionId: "q9", optionId: "ashdod", id: idA })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ta_center", id: idA })).status).toBe(400);
    expect((await vote({ questionId: "toString", optionId: "ashdod", id: idA })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ashdod" })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ashdod", id: "short" })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ashdod", id: tampered })).status).toBe(400);
    expect(await (await vote({ questionId: "q1", optionId: "ashdod", id: tampered })).json()).toEqual({
      ok: false,
      error: "הקישור אינו נכון",
    });
    expect(mocks.castVote).not.toHaveBeenCalled();
  });

  it("returns 503 when Redis is not configured", async () => {
    mocks.getRedis.mockReturnValue(null);
    expect((await vote(valid)).status).toBe(503);
    expect(mocks.castVote).not.toHaveBeenCalled();
  });

  it("counts a first vote for the hashed personal id and does not set a vote cookie", async () => {
    const response = await vote(valid);

    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenCalledWith("q1", "ashdod", "tcurrent", hashVisitorId(idA, SECRET));
    expect(hashVisitorId(idA, SECRET)).not.toBe(idA);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("rejects a second vote with the same personal id and does not retry it", async () => {
    mocks.castVote.mockResolvedValue("duplicate");
    const response = await vote({ questionId: "q1", optionId: "jerusalem", id: idA });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ ok: false, error: "כבר הצבעת" });
    expect(mocks.castVote).toHaveBeenCalledTimes(1);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("lets two different personal ids vote from the same IP address", async () => {
    const headers = { "x-forwarded-for": "203.0.113.8" };

    expect((await vote({ ...valid, optionId: "ashdod" }, headers)).status).toBe(200);
    expect((await vote({ questionId: "q1", optionId: "jerusalem", id: idB }, headers)).status).toBe(200);

    expect(mocks.castVote).toHaveBeenNthCalledWith(1, "q1", "ashdod", "tcurrent", hashVisitorId(idA, SECRET));
    expect(mocks.castVote).toHaveBeenNthCalledWith(2, "q1", "jerusalem", "tcurrent", hashVisitorId(idB, SECRET));
  });

  it("allows the same personal id to vote on another question", async () => {
    const response = await vote({ questionId: "q2", optionId: "ta_center", id: idA });
    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenCalledWith("q2", "ta_center", "tcurrent", hashVisitorId(idA, SECRET));
  });

  it("retries with the new token when a reset lands mid-request", async () => {
    mocks.getBallotToken.mockResolvedValueOnce("told").mockResolvedValueOnce("tnew");
    mocks.castVote.mockResolvedValueOnce("stale").mockResolvedValueOnce("counted");

    const response = await vote(valid);

    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenLastCalledWith("q1", "ashdod", "tnew", hashVisitorId(idA, SECRET));
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("gives up with a retryable error if the round keeps changing", async () => {
    mocks.castVote.mockResolvedValue("stale");
    const response = await vote(valid);
    expect(response.status).toBe(503);
    expect(mocks.castVote).toHaveBeenCalledTimes(2);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("refuses a vote the ballot rejects as closed without retrying", async () => {
    mocks.castVote.mockResolvedValue("closed");
    const response = await vote(valid);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, error: "ההצבעה נסגרה" });
    expect(mocks.castVote).toHaveBeenCalledTimes(1);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});
