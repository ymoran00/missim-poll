import { questionIds, questions, type QuestionId } from "@/config/questions";
import { getVoteCounts } from "@/lib/ballot";
import { getPresetPercents } from "@/lib/presets";
import { scoreOptions, type ScoredOption } from "@/lib/scoring";

export type QuestionResults = {
  total: number;
  options: ScoredOption[];
};

export type ResultsSnapshot = Record<QuestionId, QuestionResults>;

export async function getQuestionResults(questionId: QuestionId): Promise<QuestionResults> {
  const question = questions[questionId];
  const optionIds = question.options.map((option) => option.id);
  const [counts, percents] = await Promise.all([
    getVoteCounts(questionId, optionIds),
    getPresetPercents(questionId),
  ]);

  const total = optionIds.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
  const options = scoreOptions(
    question.options.map((option, index) => ({
      id: option.id,
      label: option.label,
      votes: counts[option.id] ?? 0,
      presetPercent: percents[index] ?? 0,
    })),
  );

  return { total, options };
}

export async function getResultsSnapshot(): Promise<ResultsSnapshot> {
  const ids = questionIds();
  const results = await Promise.all(ids.map((id) => getQuestionResults(id)));
  return Object.fromEntries(ids.map((id, index) => [id, results[index]])) as ResultsSnapshot;
}
