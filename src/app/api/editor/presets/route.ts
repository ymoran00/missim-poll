import { NextResponse } from "next/server";
import { requireEditor } from "@/lib/editor-guard";
import { parsePresetBody } from "@/lib/preset-rules";
import { savePresets } from "@/lib/presets";
import { getRedis, redisUnavailable } from "@/lib/redis";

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

  const parsed = parsePresetBody(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, error: "האחוזים בכל סקר חייבים להסתכם ל-100" },
      { status: 400 },
    );
  }

  await savePresets(parsed.values);
  return NextResponse.json({ ok: true });
}
