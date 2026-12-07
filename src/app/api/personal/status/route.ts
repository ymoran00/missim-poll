import { NextResponse } from "next/server";
import { questions } from "@/config/questions";
import { hasVoted } from "@/lib/ballot";
import { hasPersonalIdShape, isAuthenticPersonalId } from "@/lib/personal-id";
import { getRedis, redisUnavailable } from "@/lib/redis";
import { getRound } from "@/lib/round";
import { getVoterSecret, hashVisitorId } from "@/lib/voter";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!hasPersonalIdShape(id)) {
    return NextResponse.json({ state: "invalid" }, { headers: noStore });
  }
  if (!getRedis()) return redisUnavailable();

  const secret = await getVoterSecret();
  if (!isAuthenticPersonalId(id, secret)) {
    return NextResponse.json({ state: "invalid" }, { headers: noStore });
  }

  const round = await getRound();
  if (!round) return NextResponse.json({ state: "idle" }, { headers: noStore });

  const question = questions[round.questionId];
  if (await hasVoted(round.questionId, hashVisitorId(id, secret))) {
    return NextResponse.json(
      { state: "voted", questionId: round.questionId, endsAt: round.endsAt },
      { headers: noStore },
    );
  }

  return NextResponse.json(
    {
      state: "open",
      questionId: round.questionId,
      title: question.title,
      subtitle: question.subtitle,
      options: question.options.map((option) => ({ id: option.id, label: option.label })),
      endsAt: round.endsAt,
    },
    { headers: noStore },
  );
}
