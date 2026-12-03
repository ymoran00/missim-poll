import { questionIds, type QuestionId } from "@/config/questions";
import { getRedis } from "@/lib/redis";

const EPOCH_KEY = "ballot:epoch";

export { voteCookieName, voteStorageKey } from "@/lib/keys";

export async function getEpoch(): Promise<number> {
  const redis = getRedis();
  if (!redis) return 1;

  const value = await redis.get<number | string>(EPOCH_KEY);
  const epoch = Number(value);
  return Number.isFinite(epoch) && epoch >= 1 ? epoch : 1;
}

export async function advanceEpoch(): Promise<number> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  const next = (await getEpoch()) + 1;
  await redis.del(...questionIds().map((id) => `votes:${id}`));
  await redis.set(EPOCH_KEY, next);
  return next;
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
