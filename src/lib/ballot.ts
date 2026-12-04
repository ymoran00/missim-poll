import { questionIds, questions, type QuestionId } from "@/config/questions";
import { getRedis } from "@/lib/redis";

const TOKEN_KEY = "ballot:token";
const FALLBACK_TOKEN = "local";

export { voteCookieName, voteStorageKey } from "@/lib/keys";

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
    .del(...questionIds().map((id) => `votes:${id}`))
    .exec();
  return next;
}

// Counts the vote only if the round hasn't been reset since the caller read `token`.
const CAST_VOTE_SCRIPT = `
if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
redis.call("HINCRBY", KEYS[2], ARGV[2], 1)
return 1
`;

export async function castVote(
  questionId: QuestionId,
  optionId: string,
  token: string,
): Promise<boolean> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  const counted = await redis.eval<[string, string], number>(
    CAST_VOTE_SCRIPT,
    [TOKEN_KEY, `votes:${questionId}`],
    [token, optionId],
  );
  return Number(counted) === 1;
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
