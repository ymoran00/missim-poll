import { questions, type QuestionId } from "@/config/questions";

export type PresetMap = Record<QuestionId, Record<string, number>>;

export function percentsAreValid(values: number[]): boolean {
  if (values.length === 0) return false;
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 100)) {
    return false;
  }

  const cents = values.map((value) => Math.round(value * 100));
  const roundedCleanly = values.every(
    (value, index) => Math.abs(value - cents[index] / 100) < 1e-9,
  );
  return roundedCleanly && cents.reduce((sum, value) => sum + value, 0) === 10_000;
}

export function parsePresetBody(
  body: unknown,
): { ok: true; values: PresetMap } | { ok: false } {
  if (!body || typeof body !== "object") return { ok: false };

  const source = body as Record<string, unknown>;
  const values = {} as PresetMap;

  for (const questionId of Object.keys(questions) as QuestionId[]) {
    const entry = source[questionId];
    if (!entry || typeof entry !== "object") return { ok: false };

    const fields = entry as Record<string, unknown>;
    const numbers: number[] = [];
    const parsed: Record<string, number> = {};

    for (const option of questions[questionId].options) {
      const value = fields[option.id];
      if (typeof value !== "number") return { ok: false };
      parsed[option.id] = value;
      numbers.push(value);
    }

    if (!percentsAreValid(numbers)) return { ok: false };
    values[questionId] = parsed;
  }

  return { ok: true, values };
}
