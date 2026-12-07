import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { requireEditor } from "@/lib/editor-guard";
import { createPersonalId } from "@/lib/personal-id";
import { QR_COUNT_MAX, isQrPerPage } from "@/lib/qr-grid";
import { buildQrPdf } from "@/lib/qr-sheet";
import { getRedis, redisUnavailable } from "@/lib/redis";
import { getVoterSecret } from "@/lib/voter";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!(await requireEditor())) {
    return NextResponse.json({ ok: false, error: "נדרשת כניסה" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const count = typeof body === "object" && body && "count" in body ? body.count : undefined;
  const perPage = typeof body === "object" && body && "perPage" in body ? body.perPage : undefined;
  if (
    typeof count !== "number" ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > QR_COUNT_MAX ||
    !isQrPerPage(perPage)
  ) {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const secret = await voterSecret();
  if (!secret) return redisUnavailable();

  const ids = new Set<string>();
  while (ids.size < count) ids.add(createPersonalId(secret));

  const origin = await requestOrigin();
  const urls = [...ids].map((id) => `${origin}/personal?id=${id}`);
  const pdf = await buildQrPdf(urls, perPage);

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="qrs.pdf"',
      "Cache-Control": "no-store",
    },
  });
}

async function voterSecret() {
  const fromEnv = process.env.VOTER_HASH_SECRET?.trim();
  if ((!fromEnv || fromEnv.length < 16) && !getRedis()) return null;
  return getVoterSecret();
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
