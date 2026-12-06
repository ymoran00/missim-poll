import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireEditor: vi.fn(async () => false),
  rotateBallotToken: vi.fn(),
  savePresets: vi.fn(),
}));

vi.mock("@/lib/editor-guard", () => ({ requireEditor: mocks.requireEditor }));
vi.mock("@/lib/ballot", () => ({
  rotateBallotToken: mocks.rotateBallotToken,
  getTotalVotes: vi.fn(async () => 0),
}));
vi.mock("@/lib/presets", () => ({ savePresets: mocks.savePresets }));

const launchStream = await import("./launch/[questionId]/stream/route");
const launchPresence = await import("./launch/[questionId]/presence/route");
const editorStream = await import("./editor/stream/route");
const reset = await import("./editor/reset/route");
const presets = await import("./editor/presets/route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireEditor.mockResolvedValue(false);
});

describe("editor-only routes without a session", () => {
  it("refuses the launch vote-count stream", async () => {
    const response = await launchStream.GET(new Request("http://localhost/api/launch/q1/stream"), {
      params: Promise.resolve({ questionId: "q1" }),
    });
    expect(response.status).toBe(401);
  });

  it("refuses to close voting", async () => {
    const response = await launchPresence.POST(
      new Request("http://localhost/api/launch/q1/presence", {
        method: "POST",
        body: JSON.stringify({ viewerId: "a".repeat(32), active: false }),
      }),
      { params: Promise.resolve({ questionId: "q1" }) },
    );
    expect(response.status).toBe(401);
  });

  it("refuses the dashboard results stream", async () => {
    const response = await editorStream.GET(new Request("http://localhost/api/editor/stream"));
    expect(response.status).toBe(401);
  });

  it("refuses to reset votes", async () => {
    expect((await reset.POST()).status).toBe(401);
    expect(mocks.rotateBallotToken).not.toHaveBeenCalled();
  });

  it("refuses to save presets", async () => {
    const response = await presets.POST(
      new Request("http://localhost/api/editor/presets", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(401);
    expect(mocks.savePresets).not.toHaveBeenCalled();
  });
});

describe("launch stream with a session", () => {
  it("still 404s for an unknown question", async () => {
    mocks.requireEditor.mockResolvedValue(true);
    const response = await launchStream.GET(new Request("http://localhost/api/launch/q9/stream"), {
      params: Promise.resolve({ questionId: "q9" }),
    });
    expect(response.status).toBe(404);
  });
});
