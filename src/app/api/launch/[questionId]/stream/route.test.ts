import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireEditor: vi.fn(async () => true),
  getTotalVotes: vi.fn(async () => 0),
  claimVotingViewer: vi.fn(async () => 1),
  touchVotingViewer: vi.fn(async () => true),
}));

vi.mock("@/lib/editor-guard", () => ({ requireEditor: mocks.requireEditor }));
vi.mock("@/lib/ballot", () => ({ getTotalVotes: mocks.getTotalVotes }));
vi.mock("@/lib/voting-gate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/voting-gate")>()),
  claimVotingViewer: mocks.claimVotingViewer,
  touchVotingViewer: mocks.touchVotingViewer,
}));

const { GET } = await import("./route");

const viewerId = "cd".repeat(16);
const controllers: AbortController[] = [];

function openStream(viewer?: string) {
  const controller = new AbortController();
  controllers.push(controller);
  const url = new URL("http://localhost/api/launch/q1/stream");
  if (viewer) url.searchParams.set("viewer", viewer);
  return GET(new Request(url, { signal: controller.signal }), {
    params: Promise.resolve({ questionId: "q1" }),
  });
}

afterEach(async () => {
  for (const controller of controllers) controller.abort();
  controllers.length = 0;
  await new Promise((resolve) => setTimeout(resolve, 20));
  vi.clearAllMocks();
});

describe("GET /api/launch/[questionId]/stream", () => {
  it("refreshes voting while the launch page is connected", async () => {
    const response = await openStream(viewerId);
    expect(response.status).toBe(200);
    await vi.waitFor(() => {
      expect(mocks.claimVotingViewer).toHaveBeenCalledWith("q1", viewerId);
      expect(mocks.touchVotingViewer).toHaveBeenCalledWith("q1", viewerId, 1);
    });
  });

  it("does not open voting when the viewer id is missing", async () => {
    const response = await openStream();
    expect(response.status).toBe(200);
    await vi.waitFor(() => expect(mocks.getTotalVotes).toHaveBeenCalled());
    expect(mocks.claimVotingViewer).not.toHaveBeenCalled();
    expect(mocks.touchVotingViewer).not.toHaveBeenCalled();
  });
});
