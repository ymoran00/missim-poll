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
const launchRound = await import("./launch/[questionId]/round/route");
const personalLinks = await import("./editor/personal-links/route");
const printSheet = await import("./print/route");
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

  it("refuses to open or extend a minute", async () => {
    const response = await launchRound.POST(
      new Request("http://localhost/api/launch/q1/round", {
        method: "POST",
        body: JSON.stringify({ action: "open" }),
      }),
      { params: Promise.resolve({ questionId: "q1" }) },
    );
    expect(response.status).toBe(401);
  });

  it("refuses to mint personal links", async () => {
    const response = await personalLinks.POST(
      new Request("http://localhost/api/editor/personal-links", {
        method: "POST",
        body: JSON.stringify({ count: 1 }),
      }),
    );
    expect(response.status).toBe(401);
  });

  it("refuses to print personal QR sheets", async () => {
    const response = await printSheet.POST(
      new Request("http://localhost/api/print", {
        method: "POST",
        body: JSON.stringify({ count: 1, perPage: 1 }),
      }),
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
