import { NextResponse } from "next/server";
import { isOptionId, isQuestionId } from "@/config/questions";
import { castVote, getBallotToken } from "@/lib/ballot";
import { voteCookieName, voteCookiePrefix } from "@/lib/keys";
import { getRedis, redisUnavailable } from "@/lib/redis";

const YEAR = 60 * 60 * 24 * 365;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const questionId = typeof body === "object" && body && "questionId" in body ? body.questionId : undefined;
  const optionId = typeof body === "object" && body && "optionId" in body ? body.optionId : undefined;

  if (typeof questionId !== "string" || !isQuestionId(questionId) || typeof optionId !== "string" || !isOptionId(questionId, optionId)) {
    return NextResponse.json({ ok: false, error: "אפשרות לא מוכרת" }, { status: 400 });
  }

  if (!getRedis()) return redisUnavailable();

  const cookieNames = readCookieNames(request.headers.get("cookie") ?? "");
  let cookieName: string | null = null;

  for (let attempt = 0; attempt < 2 && !cookieName; attempt++) {
    const token = await getBallotToken();
    const candidate = voteCookieName(questionId, token);
    if (cookieNames.includes(candidate)) {
      return NextResponse.json({ ok: false, error: "כבר הצבעת" }, { status: 409 });
    }
    if (await castVote(questionId, optionId, token)) cookieName = candidate;
  }

  if (!cookieName) {
    return NextResponse.json({ ok: false, error: "ההצבעה נכשלה, נסו שוב" }, { status: 503 });
  }

  const response = NextResponse.json({ ok: true });
  const prefix = voteCookiePrefix(questionId);
  for (const stale of cookieNames) {
    if (stale.startsWith(prefix) || stale === `voted_${questionId}`) response.cookies.delete(stale);
  }
  response.cookies.set({
    name: cookieName,
    value: "1",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: YEAR,
  });
  return response;
}

function readCookieNames(header: string) {
  return header
    .split(";")
    .map((part) => part.trim().split("=")[0])
    .filter(Boolean);
}
