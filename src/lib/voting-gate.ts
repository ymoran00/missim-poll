import type { QuestionId } from "@/config/questions";
import { getRedis } from "@/lib/redis";

// The launch page refreshes about once a second. This outlives an EventSource
// reconnect, and a crashed browser still closes voting shortly after.
export const VOTING_VIEWER_TTL_MS = 12_000;

export function votingOpenKey(questionId: QuestionId) {
  return `voting:open:${questionId}`;
}

function generationKey(questionId: QuestionId) {
  return `voting:viewer:${questionId}`;
}

export function isViewerId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
}

// Returns the generation this connection must keep presenting. A later release bumps it.
const CLAIM_SCRIPT = `
local generation = redis.call("HGET", KEYS[1], ARGV[1])
if not generation then
  redis.call("HSET", KEYS[1], ARGV[1], "1")
  return 1
end
return tonumber(generation)
`;

// Refreshes this viewer only if the launch page has not released it since claim.
const TOUCH_SCRIPT = `
if redis.call("HGET", KEYS[2], ARGV[1]) ~= ARGV[2] then
  return 0
end
redis.call("ZADD", KEYS[1], ARGV[3], ARGV[1])
redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", ARGV[4])
return 1
`;

const RELEASE_SCRIPT = `
redis.call("HINCRBY", KEYS[2], ARGV[1], 1)
redis.call("ZREM", KEYS[1], ARGV[1])
return 1
`;

export async function claimVotingViewer(
  questionId: QuestionId,
  viewerId: string,
): Promise<number | null> {
  const redis = getRedis();
  if (!redis) return null;

  const generation = await redis.eval<string[], number>(
    CLAIM_SCRIPT,
    [generationKey(questionId)],
    [viewerId],
  );
  const parsed = Number(generation);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export async function touchVotingViewer(
  questionId: QuestionId,
  viewerId: string,
  generation: number,
  now = Date.now(),
): Promise<boolean> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  const touched = await redis.eval<string[], number>(
    TOUCH_SCRIPT,
    [votingOpenKey(questionId), generationKey(questionId)],
    [viewerId, String(generation), String(now + VOTING_VIEWER_TTL_MS), String(now)],
  );
  return Number(touched) === 1;
}

export async function releaseVotingViewer(questionId: QuestionId, viewerId: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  await redis.eval<string[], number>(
    RELEASE_SCRIPT,
    [votingOpenKey(questionId), generationKey(questionId)],
    [viewerId],
  );
}

export async function isVotingOpen(questionId: QuestionId, now = Date.now()): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  const key = votingOpenKey(questionId);
  await redis.zremrangebyscore(key, "-inf", now);
  const count = await redis.zcard(key);
  return Number(count) > 0;
}
