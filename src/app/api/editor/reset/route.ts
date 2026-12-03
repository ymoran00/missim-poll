import { NextResponse } from "next/server";
import { advanceEpoch } from "@/lib/ballot";
import { requireEditor } from "@/lib/editor-guard";
import { getRedis, redisUnavailable } from "@/lib/redis";

export async function POST() {
  if (!(await requireEditor())) {
    return NextResponse.json({ ok: false, error: "נדרשת כניסה" }, { status: 401 });
  }
  if (!getRedis()) return redisUnavailable();

  await advanceEpoch();
  return NextResponse.json({ ok: true });
}
