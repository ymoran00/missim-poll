import { afterEach, describe, expect, it, vi } from "vitest";
import type { ActiveRound } from "@/lib/round";

const mocks = vi.hoisted(() => ({
  requireEditor: vi.fn(async () => true),
  getTotalVotes: vi.fn(async () => 4),
  getRound: vi.fn(async (): Promise<ActiveRound | null> => ({ questionId: "q1", endsAt: 123 })),
}));

vi.mock("@/lib/editor-guard", () => ({ requireEditor: mocks.requireEditor }));
vi.mock("@/lib/ballot", () => ({ getTotalVotes: mocks.getTotalVotes }));
vi.mock("@/lib/round", () => ({ getRound: mocks.getRound }));

const { GET } = await import("./route");

const controllers: AbortController[] = [];

function openStream(questionId = "q1") {
  const controller = new AbortController();
  controllers.push(controller);
  return GET(new Request(`http://localhost/api/launch/${questionId}/stream`, { signal: controller.signal }), {
    params: Promise.resolve({ questionId }),
  });
}

afterEach(async () => {
  for (const controller of controllers) controller.abort();
  controllers.length = 0;
  await new Promise((resolve) => setTimeout(resolve, 20));
  vi.clearAllMocks();
});

describe("GET /api/launch/[questionId]/stream", () => {
  it("sends the vote total and this screen's deadline", async () => {
    const response = await openStream();
    expect(response.status).toBe(200);
    const text = await readUntil(response, "event: round");
    expect(text).toContain("event: count\ndata: 4");
    expect(text).toMatch(/event: round\ndata: 123\|\d+/);
  });

  it("sends a zero deadline when another category is the running round", async () => {
    mocks.getRound.mockResolvedValue({ questionId: "q2", endsAt: 999 });
    const response = await openStream("q1");
    const text = await readUntil(response, "event: round");
    expect(text).toMatch(/event: round\ndata: 0\|\d+/);
  });
});

async function readUntil(response: Response, marker: string) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("missing body");
  const decoder = new TextDecoder();
  let text = "";
  const started = Date.now();
  while (!text.includes(marker) && Date.now() - started < 3000) {
    const { value, done } = await reader.read();
    if (done) break;
    text += decoder.decode(value);
  }
  return text;
}
