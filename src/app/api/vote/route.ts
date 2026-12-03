import { NextResponse } from "next/server";
import { isOptionId, isQuestionId } from "@/config/questions";
import { getEpoch } from "@/lib/ballot";
import { voteCookieName } from "@/lib/keys";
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

  const redis = getRedis();
  if (!redis) return redisUnavailable();

  const epoch = await getEpoch();
  const existing = request.headers.get("cookie") ?? "";
  const voted = readCookie(existing, voteCookieName(questionId));
  if (voted === String(epoch)) {
    return NextResponse.json({ ok: false, error: "כבר הצבעת" }, { status: 409 });
  }

  await redis.hincrby(`votes:${questionId}`, optionId, 1);

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: voteCookieName(questionId),
    value: String(epoch),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: YEAR,
  });
  return response;
}

function readCookie(header: string, name: string) {
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}
