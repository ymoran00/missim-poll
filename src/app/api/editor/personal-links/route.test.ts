import { beforeEach, describe, expect, it, vi } from "vitest";
import { isAuthenticPersonalId } from "@/lib/personal-id";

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

function create(body: unknown) {
  return POST(
    new Request("http://vote.example/api/editor/personal-links", {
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
});

describe("POST /api/editor/personal-links", () => {
  it("returns that many authentic personal urls", async () => {
    const response = await create({ count: 3 });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { links: string[] };
    expect(payload.links).toHaveLength(3);
    for (const link of payload.links) {
      const id = new URL(link).searchParams.get("id");
      expect(link.startsWith("https://vote.example/personal?id=")).toBe(true);
      expect(isAuthenticPersonalId(id, SECRET)).toBe(true);
    }
    expect(new Set(payload.links).size).toBe(3);
  });

  it("rejects a count outside 1 to 200", async () => {
    expect((await create({ count: 0 })).status).toBe(400);
    expect((await create({ count: 201 })).status).toBe(400);
    expect((await create({ count: 1.5 })).status).toBe(400);
  });
});
