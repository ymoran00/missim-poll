import { NextResponse } from "next/server";
import { isQuestionId } from "@/config/questions";
import { requireEditor } from "@/lib/editor-guard";
import { getRedis, redisUnavailable } from "@/lib/redis";
import { isViewerId, releaseVotingViewer } from "@/lib/voting-gate";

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

  const viewerId = typeof body === "object" && body && "viewerId" in body ? body.viewerId : undefined;
  const active = typeof body === "object" && body && "active" in body ? body.active : undefined;
  if (!isViewerId(viewerId) || active !== false) {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  await releaseVotingViewer(questionId, viewerId);
  return NextResponse.json({ ok: true });
}
