import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireEditor: vi.fn(async () => true),
  getRedis: vi.fn<() => object | null>(() => ({})),
  releaseVotingViewer: vi.fn(async () => undefined),
}));

vi.mock("@/lib/editor-guard", () => ({ requireEditor: mocks.requireEditor }));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  getRedis: mocks.getRedis,
}));
vi.mock("@/lib/voting-gate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/voting-gate")>()),
  releaseVotingViewer: mocks.releaseVotingViewer,
}));

const { POST } = await import("./route");

const viewerId = "ab".repeat(16);

function close(questionId: string, body: unknown) {
  return POST(
    new Request(`http://localhost/api/launch/${questionId}/presence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ questionId }) },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireEditor.mockResolvedValue(true);
  mocks.getRedis.mockReturnValue({});
});

describe("POST /api/launch/[questionId]/presence", () => {
  it("releases the screen that left", async () => {
    const response = await close("q1", { viewerId, active: false });
    expect(response.status).toBe(200);
    expect(mocks.releaseVotingViewer).toHaveBeenCalledWith("q1", viewerId);
  });

  it("refuses without an editor session", async () => {
    mocks.requireEditor.mockResolvedValue(false);
    expect((await close("q1", { viewerId, active: false })).status).toBe(401);
    expect(mocks.releaseVotingViewer).not.toHaveBeenCalled();
  });

  it("rejects an unknown question, a bad body, and a refresh", async () => {
    expect((await close("q9", { viewerId, active: false })).status).toBe(404);
    expect((await close("q1", "{not json")).status).toBe(400);
    expect((await close("q1", { viewerId: "nope", active: false })).status).toBe(400);
    expect((await close("q1", { viewerId, active: true })).status).toBe(400);
    expect(mocks.releaseVotingViewer).not.toHaveBeenCalled();
  });

  it("returns 503 when Redis is not configured", async () => {
    mocks.getRedis.mockReturnValue(null);
    expect((await close("q1", { viewerId, active: false })).status).toBe(503);
    expect(mocks.releaseVotingViewer).not.toHaveBeenCalled();
  });
});
