import { PDFDocument } from "pdf-lib";
import { beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "test-voter-secret";

const mocks = vi.hoisted(() => ({
  requireEditor: vi.fn(async () => true),
  getRedis: vi.fn<() => object | null>(() => ({})),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "vote.example", "x-forwarded-proto": "https" }),
}));
vi.mock("@/lib/editor-guard", () => ({ requireEditor: mocks.requireEditor }));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  getRedis: mocks.getRedis,
}));

const { POST } = await import("./route");

beforeEach(() => {
  process.env.VOTER_HASH_SECRET = SECRET;
  mocks.requireEditor.mockResolvedValue(true);
  mocks.getRedis.mockReturnValue({});
});

describe("POST /api/print pdf", () => {
  it("returns one landscape page when four codes fit on a page", async () => {
    const response = await POST(
      new Request("http://vote.example/api/print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: 4, perPage: 4 }),
      }),
    );

    expect(response.status).toBe(200);
    const pdf = await PDFDocument.load(new Uint8Array(await response.arrayBuffer()));
    expect(pdf.getPageCount()).toBe(1);
    const { width, height } = pdf.getPage(0).getSize();
    expect(width).toBeGreaterThan(height);
  });
});
