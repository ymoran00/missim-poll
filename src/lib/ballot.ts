import { questionIds, questions, type QuestionId } from "@/config/questions";
import { getRedis } from "@/lib/redis";
import { ROUND_KEY, roundResetKeys } from "@/lib/round";

const TOKEN_KEY = "ballot:token";
const FALLBACK_TOKEN = "local";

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
    .del(...questionIds().flatMap((id) => [`votes:${id}`, `voters:${id}`]), ...roundResetKeys())
    .exec();
  return next;
}

// 1 counted, 0 the round token changed, -1 this question is not the running minute,
// -2 this personal id already has a vote in the round.
// The deadline check and the unique insert share this script, so a vote cannot
// land twice or after the minute ends, including two requests at once.
const CAST_VOTE_SCRIPT = `
if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
local round = redis.call("GET", KEYS[3])
if not round then return -1 end
local q, started, ends = string.match(round, "^([^|]+)|([^|]+)|([^|]+)$")
if q ~= ARGV[5] or tonumber(ends) <= tonumber(ARGV[3]) then return -1 end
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
    [TOKEN_KEY, `votes:${questionId}`, ROUND_KEY, `voters:${questionId}`],
    [token, optionId, String(Date.now()), voterHash, questionId],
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

export async function hasVoted(questionId: QuestionId, voterHash: string): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;
  const value = await redis.hget<string>(`voters:${questionId}`, voterHash);
  return value != null && value !== "";
}

export async function getTotalVotes(questionId: QuestionId): Promise<number> {
  const optionIds = questions[questionId].options.map((option) => option.id);
  const counts = await getVoteCounts(questionId, optionIds);
  return optionIds.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
}
