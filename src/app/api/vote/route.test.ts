import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRedis: vi.fn<() => object | null>(() => ({})),
  getBallotToken: vi.fn(async () => "tcurrent"),
  castVote: vi.fn(async () => true),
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

function vote(body: unknown, cookie?: string) {
  return POST(
    new Request("http://localhost/api/vote", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getRedis.mockReturnValue({});
  mocks.getBallotToken.mockResolvedValue("tcurrent");
  mocks.castVote.mockResolvedValue(true);
});

describe("POST /api/vote", () => {
  it("rejects malformed JSON and unknown questions or options", async () => {
    expect((await vote("{not json")).status).toBe(400);
    expect((await vote({ questionId: "q9", optionId: "ashdod" })).status).toBe(400);
    expect((await vote({ questionId: "q1", optionId: "ta_center" })).status).toBe(400);
    expect((await vote({ questionId: "toString", optionId: "ashdod" })).status).toBe(400);
    expect(mocks.castVote).not.toHaveBeenCalled();
  });

  it("returns 503 when Redis is not configured", async () => {
    mocks.getRedis.mockReturnValue(null);
    expect((await vote({ questionId: "q1", optionId: "ashdod" })).status).toBe(503);
  });

  it("counts the vote and sets a cookie for the current round", async () => {
    const response = await vote({ questionId: "q1", optionId: "ashdod" });

    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenCalledWith("q1", "ashdod", "tcurrent");
    expect(response.headers.getSetCookie()).toContainEqual(
      expect.stringMatching(/^voted_q1_tcurrent=1;.*HttpOnly/i),
    );
  });

  it("refuses a second vote in the same round without counting it", async () => {
    const response = await vote({ questionId: "q1", optionId: "ashdod" }, "voted_q1_tcurrent=1");
    expect(response.status).toBe(409);
    expect(mocks.castVote).not.toHaveBeenCalled();
  });

  it("allows voting on another question", async () => {
    const response = await vote({ questionId: "q2", optionId: "ta_center" }, "voted_q1_tcurrent=1");
    expect(response.status).toBe(200);
  });

  it("clears this question's cookies from earlier rounds only", async () => {
    const response = await vote(
      { questionId: "q1", optionId: "ashdod" },
      "voted_q1_told=1; voted_q1=1; voted_q2_told=1; other=1",
    );

    const cleared = response.headers
      .getSetCookie()
      .filter((cookie) => /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(cookie))
      .map((cookie) => cookie.split("=")[0]);
    expect(cleared.sort()).toEqual(["voted_q1", "voted_q1_told"]);
  });

  it("retries with the new token when a reset lands mid-request", async () => {
    mocks.getBallotToken.mockResolvedValueOnce("told").mockResolvedValueOnce("tnew");
    mocks.castVote.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    const response = await vote({ questionId: "q1", optionId: "ashdod" });

    expect(response.status).toBe(200);
    expect(mocks.castVote).toHaveBeenLastCalledWith("q1", "ashdod", "tnew");
    expect(response.headers.getSetCookie()).toContainEqual(expect.stringMatching(/^voted_q1_tnew=1;/));
  });

  it("gives up with a retryable error if the round keeps changing", async () => {
    mocks.castVote.mockResolvedValue(false);
    const response = await vote({ questionId: "q1", optionId: "ashdod" });
    expect(response.status).toBe(503);
    expect(mocks.castVote).toHaveBeenCalledTimes(2);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});
