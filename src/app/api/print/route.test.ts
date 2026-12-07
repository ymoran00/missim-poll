import { beforeEach, describe, expect, it, vi } from "vitest";
import { isAuthenticPersonalId } from "@/lib/personal-id";
import type { QrPerPage } from "@/lib/qr-grid";

const SECRET = "test-voter-secret";

const mocks = vi.hoisted(() => ({
  requireEditor: vi.fn(async () => true),
  getRedis: vi.fn<() => object | null>(() => ({})),
  buildQrPdf: vi.fn(async (_urls: string[], _perPage: QrPerPage) => new Uint8Array([0x25, 0x50, 0x44, 0x46])),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "vote.example", "x-forwarded-proto": "https" }),
}));
vi.mock("@/lib/editor-guard", () => ({ requireEditor: mocks.requireEditor }));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  getRedis: mocks.getRedis,
}));
vi.mock("@/lib/qr-sheet", () => ({ buildQrPdf: mocks.buildQrPdf }));

const { POST } = await import("./route");

function create(body: unknown) {
  return POST(
    new Request("http://vote.example/api/print", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.VOTER_HASH_SECRET = SECRET;
  mocks.requireEditor.mockResolvedValue(true);
  mocks.getRedis.mockReturnValue({});
  mocks.buildQrPdf.mockResolvedValue(new Uint8Array([0x25, 0x50, 0x44, 0x46]));
});

describe("POST /api/print", () => {
  it("builds a pdf of distinct authentic personal urls", async () => {
    const response = await create({ count: 200, perPage: 8 });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain("qrs.pdf");

    const [urls, perPage] = mocks.buildQrPdf.mock.calls[0];
    expect(perPage).toBe(8);
    expect(urls).toHaveLength(200);
    expect(new Set(urls).size).toBe(200);
    for (const link of urls) {
      const id = new URL(link).searchParams.get("id");
      expect(link.startsWith("https://vote.example/personal?id=")).toBe(true);
      expect(isAuthenticPersonalId(id, SECRET)).toBe(true);
    }
  });

  it("rejects printing when no voter secret is available", async () => {
    delete process.env.VOTER_HASH_SECRET;
    mocks.getRedis.mockReturnValue(null);
    expect((await create({ count: 1, perPage: 1 })).status).toBe(503);
    expect(mocks.buildQrPdf).not.toHaveBeenCalled();
  });

  it("rejects a count or grid outside the allowed range", async () => {
    expect((await create({ count: 0, perPage: 8 })).status).toBe(400);
    expect((await create({ count: 10001, perPage: 8 })).status).toBe(400);
    expect((await create({ count: 1.5, perPage: 8 })).status).toBe(400);
    expect((await create({ count: 8, perPage: 3 })).status).toBe(400);
    expect(mocks.buildQrPdf).not.toHaveBeenCalled();
  });
});
