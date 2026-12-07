import { NextResponse } from "next/server";
import { isQuestionId } from "@/config/questions";
import { requireEditor } from "@/lib/editor-guard";
import { getRedis, redisUnavailable } from "@/lib/redis";
import { extendRound, openRound } from "@/lib/round";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ questionId: string }> },
) {
  if (!(await requireEditor())) {
    return NextResponse.json({ ok: false, error: "נדרשת כניסה" }, { status: 401 });
  }

  const { questionId } = await params;
  if (!isQuestionId(questionId)) {
    return NextResponse.json({ ok: false, error: "שאלה לא מוכרת" }, { status: 404 });
  }
  if (!getRedis()) return redisUnavailable();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const action = typeof body === "object" && body && "action" in body ? body.action : undefined;
  if (action !== "open" && action !== "extend") {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const state = action === "open" ? await openRound(questionId) : await extendRound(questionId);
  if (state.status === "ended") return NextResponse.json({ ok: true, status: "ended" });
  return NextResponse.json({
    ok: true,
    status: "running",
    endsAt: state.endsAt,
    serverNow: Date.now(),
  });
}
