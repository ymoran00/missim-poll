import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashVisitorId } from "@/lib/voter";

const SECRET = "test-voter-secret";

const mocks = vi.hoisted(() => ({
  getRedis: vi.fn<() => object | null>(() => ({})),
  getBallotToken: vi.fn(async () => "tcurrent"),
  castVote: vi.fn(async (): Promise<"counted" | "stale" | "closed" | "duplicate"> => "counted"),
  isVotingOpen: vi.fn(async () => true),
}));

vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  getRedis: mocks.getRedis,
}));
vi.mock("@/lib/ballot", () => ({
  getBallotToken: mocks.getBallotToken,
  castVote: mocks.castVote,
}));
vi.mock("@/lib/voting-gate", () => ({
  isVotingOpen: mocks.isVotingOpen,
}));

const { POST } = await import("./route");

const visitorA = "visitor-aaa";
const visitorB = "visitor-bbb";
const valid = { questionId: "q1", optionId: "ashdod", visitorId: visitorA };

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
  mocks.isVotingOpen.mockResolvedValue(true);
});

describe("POST /api/vote", () => {
  it("rejects malformed JSON, unknown options, and a missing visitor id", async () => {
    expect((await vote("{not json")).status).toBe(400);
    expect((await vote({ questionId: "q9", optionId: "ashdod", visitorId: visitorA })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ta_center", visitorId: visitorA })).status).toBe(400);
    expect((await vote({ questionId: "toString", optionId: "ashdod", visitorId: visitorA })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ashdod" })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ashdod", visitorId: "short" })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ashdod", visitorId: "bad id!!" })).status).toBe(400);
    expect(mocks.castVote).not.toHaveBeenCalled();
  });

  it("returns 503 when Redis is not configured", async () => {
    mocks.getRedis.mockReturnValue(null);
    expect((await vote(valid)).status).toBe(503);
    expect(mocks.castVote).not.toHaveBeenCalled();
  });

  it("counts a first vote for the hashed visitor id and does not set a vote cookie", async () => {
    const response = await vote(valid);

    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenCalledWith("q1", "ashdod", "tcurrent", hashVisitorId(visitorA, SECRET));
    expect(hashVisitorId(visitorA, SECRET)).not.toBe(visitorA);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("rejects a second vote with the same fingerprint and does not retry it", async () => {
    mocks.castVote.mockResolvedValue("duplicate");
    const response = await vote({ questionId: "q1", optionId: "jerusalem", visitorId: visitorA });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ ok: false, error: "כבר הצבעת" });
    expect(mocks.castVote).toHaveBeenCalledTimes(1);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("rejects an incognito-like session that presents the same fingerprint and no cookie", async () => {
    mocks.castVote.mockResolvedValueOnce("counted").mockResolvedValueOnce("duplicate");

    expect((await vote(valid)).status).toBe(200);
    const again = await vote({ questionId: "q1", optionId: "jerusalem", visitorId: visitorA });

    expect(again.status).toBe(409);
    expect(mocks.castVote).toHaveBeenNthCalledWith(2, "q1", "jerusalem", "tcurrent", hashVisitorId(visitorA, SECRET));
  });

  it("lets two different fingerprints vote from the same IP address", async () => {
    const headers = { "x-forwarded-for": "203.0.113.8" };

    expect((await vote({ ...valid, optionId: "ashdod" }, headers)).status).toBe(200);
    expect((await vote({ questionId: "q1", optionId: "jerusalem", visitorId: visitorB }, headers)).status).toBe(200);

    expect(mocks.castVote).toHaveBeenNthCalledWith(1, "q1", "ashdod", "tcurrent", hashVisitorId(visitorA, SECRET));
    expect(mocks.castVote).toHaveBeenNthCalledWith(2, "q1", "jerusalem", "tcurrent", hashVisitorId(visitorB, SECRET));
    expect(mocks.castVote.mock.calls[0]).toHaveLength(4);
  });

  it("does not treat a leftover vote cookie as proof the visitor already voted", async () => {
    const response = await vote(valid, { cookie: "voted_q1_tcurrent=1" });
    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenCalledTimes(1);
  });

  it("allows the same fingerprint to vote on another question", async () => {
    const response = await vote({ questionId: "q2", optionId: "ta_center", visitorId: visitorA });
    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenCalledWith("q2", "ta_center", "tcurrent", hashVisitorId(visitorA, SECRET));
  });

  it("retries with the new token when a reset lands mid-request", async () => {
    mocks.getBallotToken.mockResolvedValueOnce("told").mockResolvedValueOnce("tnew");
    mocks.castVote.mockResolvedValueOnce("stale").mockResolvedValueOnce("counted");

    const response = await vote(valid);

    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenLastCalledWith("q1", "ashdod", "tnew", hashVisitorId(visitorA, SECRET));
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("gives up with a retryable error if the round keeps changing", async () => {
    mocks.castVote.mockResolvedValue("stale");
    const response = await vote(valid);
    expect(response.status).toBe(503);
    expect(mocks.castVote).toHaveBeenCalledTimes(2);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("refuses a vote while the launch page is closed", async () => {
    mocks.isVotingOpen.mockResolvedValue(false);
    const response = await vote(valid);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, error: "ההצבעה נסגרה" });
    expect(mocks.castVote).not.toHaveBeenCalled();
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
