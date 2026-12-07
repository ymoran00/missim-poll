import { NextResponse } from "next/server";
import { isOptionId, isQuestionId } from "@/config/questions";
import { castVote, getBallotToken } from "@/lib/ballot";
import { isAuthenticPersonalId } from "@/lib/personal-id";
import { getRedis, redisUnavailable } from "@/lib/redis";
import { getVoterSecret, hashVisitorId } from "@/lib/voter";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const questionId = typeof body === "object" && body && "questionId" in body ? body.questionId : undefined;
  const optionId = typeof body === "object" && body && "optionId" in body ? body.optionId : undefined;
  const id = typeof body === "object" && body && "id" in body ? body.id : undefined;

  if (typeof questionId !== "string" || !isQuestionId(questionId) || typeof optionId !== "string" || !isOptionId(questionId, optionId)) {
    return NextResponse.json({ ok: false, error: "אפשרות לא מוכרת" }, { status: 400 });
  }

  if (!getRedis()) return redisUnavailable();

  const secret = await getVoterSecret();
  if (!isAuthenticPersonalId(id, secret)) {
    return NextResponse.json({ ok: false, error: "הקישור אינו נכון" }, { status: 400 });
  }

  const voterHash = hashVisitorId(id, secret);
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getBallotToken();
    const result = await castVote(questionId, optionId, token, voterHash);
    if (result === "closed") return votingClosed();
    if (result === "duplicate") {
      return NextResponse.json({ ok: false, error: "כבר הצבעת" }, { status: 409 });
    }
    if (result === "counted") return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "ההצבעה נכשלה, נסו שוב" }, { status: 503 });
}

function votingClosed() {
  return NextResponse.json({ ok: false, error: "ההצבעה נסגרה" }, { status: 403 });
}
