import { NextResponse } from "next/server";
import { isOptionId, isQuestionId } from "@/config/questions";
import { castVote, getBallotToken } from "@/lib/ballot";
import { getRedis, redisUnavailable } from "@/lib/redis";
import { getVoterSecret, hashVisitorId, isVisitorId } from "@/lib/voter";
import { isVotingOpen } from "@/lib/voting-gate";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const questionId = typeof body === "object" && body && "questionId" in body ? body.questionId : undefined;
  const optionId = typeof body === "object" && body && "optionId" in body ? body.optionId : undefined;
  const visitorId = typeof body === "object" && body && "visitorId" in body ? body.visitorId : undefined;

  if (typeof questionId !== "string" || !isQuestionId(questionId) || typeof optionId !== "string" || !isOptionId(questionId, optionId)) {
    return NextResponse.json({ ok: false, error: "אפשרות לא מוכרת" }, { status: 400 });
  }
  if (!isVisitorId(visitorId)) {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  if (!getRedis()) return redisUnavailable();

  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getBallotToken();
    if (!(await isVotingOpen(questionId))) return votingClosed();

    const voterHash = hashVisitorId(visitorId, await getVoterSecret());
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
