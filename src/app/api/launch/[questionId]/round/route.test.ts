import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RoundState } from "@/lib/round";

const mocks = vi.hoisted(() => ({
  requireEditor: vi.fn(async () => true),
  getRedis: vi.fn<() => object | null>(() => ({})),
  openRound: vi.fn(async (): Promise<RoundState> => ({ status: "running", endsAt: 60_000 })),
  extendRound: vi.fn(async (): Promise<RoundState> => ({ status: "running", endsAt: 120_000 })),
}));

vi.mock("@/lib/editor-guard", () => ({ requireEditor: mocks.requireEditor }));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  getRedis: mocks.getRedis,
}));
vi.mock("@/lib/round", () => ({
  openRound: mocks.openRound,
  extendRound: mocks.extendRound,
}));

const { POST } = await import("./route");

function call(questionId: string, body: unknown) {
  return POST(
    new Request(`http://localhost/api/launch/${questionId}/round`, {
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
  mocks.openRound.mockResolvedValue({ status: "running", endsAt: 60_000 });
  mocks.extendRound.mockResolvedValue({ status: "running", endsAt: 120_000 });
});

describe("POST /api/launch/[questionId]/round", () => {
  it("starts a minute on the first open", async () => {
    const response = await call("q1", { action: "open" });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, status: "running", endsAt: 60_000 });
    expect(body.serverNow).toEqual(expect.any(Number));
    expect(mocks.openRound).toHaveBeenCalledWith("q1");
    expect(mocks.extendRound).not.toHaveBeenCalled();
  });

  it("reports an ended minute without extending it", async () => {
    mocks.openRound.mockResolvedValue({ status: "ended" });
    expect(await (await call("q1", { action: "open" })).json()).toEqual({ ok: true, status: "ended" });
  });

  it("adds a minute only for the extend action", async () => {
    const response = await call("q2", { action: "extend" });
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, status: "running", endsAt: 120_000 });
    expect(body.serverNow).toEqual(expect.any(Number));
    expect(mocks.extendRound).toHaveBeenCalledWith("q2");
  });

  it("rejects an unknown question or action", async () => {
    expect((await call("q9", { action: "open" })).status).toBe(404);
    expect((await call("q1", { action: "restart" })).status).toBe(400);
    expect((await call("q1", "{")).status).toBe(400);
    expect(mocks.openRound).not.toHaveBeenCalled();
  });
});
