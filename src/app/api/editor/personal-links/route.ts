import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { requireEditor } from "@/lib/editor-guard";
import { createPersonalId } from "@/lib/personal-id";
import { getRedis, redisUnavailable } from "@/lib/redis";
import { getVoterSecret } from "@/lib/voter";

export const dynamic = "force-dynamic";

const MAX_LINKS = 200;

export async function POST(request: Request) {
  if (!(await requireEditor())) {
    return NextResponse.json({ ok: false, error: "נדרשת כניסה" }, { status: 401 });
  }
  if (!getRedis()) return redisUnavailable();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const count = typeof body === "object" && body && "count" in body ? body.count : undefined;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > MAX_LINKS) {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const secret = await getVoterSecret();
  const ids = new Set<string>();
  while (ids.size < count) ids.add(createPersonalId(secret));

  const origin = await requestOrigin();
  return NextResponse.json({
    ok: true,
    links: [...ids].map((id) => `${origin}/personal?id=${id}`),
  });
}

async function requestOrigin() {
  const headerList = await headers();
  const forwardedHost = headerList.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || headerList.get("host") || "localhost:3000";
  const proto =
    headerList.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}
