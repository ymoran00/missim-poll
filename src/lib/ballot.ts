import { questionIds, questions, type QuestionId } from "@/config/questions";
import { getRedis } from "@/lib/redis";
import { votingOpenKey } from "@/lib/voting-gate";

const TOKEN_KEY = "ballot:token";
const FALLBACK_TOKEN = "local";

export { voteStorageKey } from "@/lib/keys";

function randomToken() {
  // Letter prefix keeps Upstash from JSON-parsing an all-digit or "1e5…" token into a number.
  return `t${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export async function getBallotToken(): Promise<string> {
  const redis = getRedis();
  if (!redis) return FALLBACK_TOKEN;

  const value = await redis.get<string>(TOKEN_KEY);
  if (typeof value === "string" && value) return value;

  const created = randomToken();
  if ((await redis.set(TOKEN_KEY, created, { nx: true })) === "OK") return created;

  const winner = await redis.get<string>(TOKEN_KEY);
  return typeof winner === "string" && winner ? winner : created;
}

export async function rotateBallotToken(): Promise<string> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  const next = randomToken();
  await redis
    .multi()
    .set(TOKEN_KEY, next)
    .del(...questionIds().flatMap((id) => [`votes:${id}`, `voters:${id}`]))
    .exec();
  return next;
}

// 1 counted, 0 the round token changed, -1 the launch screen is not open,
// -2 this visitor hash already has a vote in the round.
// The open check and the unique insert share this script, so a vote cannot
// land twice or after the screen closes, including two requests at once.
const CAST_VOTE_SCRIPT = `
if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
redis.call("ZREMRANGEBYSCORE", KEYS[3], "-inf", ARGV[3])
if redis.call("ZCARD", KEYS[3]) == 0 then return -1 end
if redis.call("HSETNX", KEYS[4], ARGV[4], ARGV[2]) == 0 then return -2 end
redis.call("HINCRBY", KEYS[2], ARGV[2], 1)
return 1
`;

export async function castVote(
  questionId: QuestionId,
  optionId: string,
  token: string,
  voterHash: string,
): Promise<"counted" | "stale" | "closed" | "duplicate"> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  const counted = await redis.eval<string[], number>(
    CAST_VOTE_SCRIPT,
    [TOKEN_KEY, `votes:${questionId}`, votingOpenKey(questionId), `voters:${questionId}`],
    [token, optionId, String(Date.now()), voterHash],
  );
  if (Number(counted) === 1) return "counted";
  if (Number(counted) === -1) return "closed";
  if (Number(counted) === -2) return "duplicate";
  return "stale";
}

export async function getVoteCounts(
  questionId: QuestionId,
  optionIds: string[],
): Promise<Record<string, number>> {
  const counts = Object.fromEntries(optionIds.map((id) => [id, 0]));
  const redis = getRedis();
  if (!redis) return counts;

  const raw = await redis.hgetall<Record<string, number | string>>(`votes:${questionId}`);
  if (!raw) return counts;

  for (const id of optionIds) {
    const count = Number(raw[id] ?? 0);
    counts[id] = Number.isFinite(count) && count > 0 ? count : 0;
  }
  return counts;
}

export async function getTotalVotes(questionId: QuestionId): Promise<number> {
  const optionIds = questions[questionId].options.map((option) => option.id);
  const counts = await getVoteCounts(questionId, optionIds);
  return optionIds.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
}
