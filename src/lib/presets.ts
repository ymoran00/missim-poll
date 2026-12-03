import { questions, type QuestionId } from "@/config/questions";
import { getRedis } from "@/lib/redis";
import type { PresetMap } from "@/lib/preset-rules";
import { evenSplit } from "@/lib/scoring";

export { percentsAreValid, parsePresetBody } from "@/lib/preset-rules";
export type { PresetMap } from "@/lib/preset-rules";

export async function getPresetPercents(questionId: QuestionId): Promise<number[]> {
  const optionIds = questions[questionId].options.map((option) => option.id);
  const redis = getRedis();
  if (!redis) return evenSplit(optionIds.length);

  const raw = await redis.hgetall<Record<string, number | string>>(`preset:${questionId}`);
  if (!raw || Object.keys(raw).length === 0) return evenSplit(optionIds.length);

  return optionIds.map((id) => {
    const value = Number(raw[id]);
    return Number.isFinite(value) ? value : 0;
  });
}

export async function getSavedPresets(): Promise<Record<QuestionId, Record<string, string>>> {
  const saved = {} as Record<QuestionId, Record<string, string>>;

  for (const questionId of Object.keys(questions) as QuestionId[]) {
    const fields: Record<string, string> = {};
    for (const option of questions[questionId].options) fields[option.id] = "";
    saved[questionId] = fields;
  }

  const redis = getRedis();
  if (!redis) return saved;

  await Promise.all(
    (Object.keys(questions) as QuestionId[]).map(async (questionId) => {
      const raw = await redis.hgetall<Record<string, number | string>>(`preset:${questionId}`);
      if (!raw) return;
      for (const option of questions[questionId].options) {
        const value = raw[option.id];
        if (value !== undefined && value !== null && value !== "") {
          saved[questionId][option.id] = String(value);
        }
      }
    }),
  );

  return saved;
}

export async function savePresets(values: PresetMap) {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  await Promise.all(
    (Object.keys(values) as QuestionId[]).map((questionId) =>
      redis.hset(`preset:${questionId}`, values[questionId]),
    ),
  );
}
