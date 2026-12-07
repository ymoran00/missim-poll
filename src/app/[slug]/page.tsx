import { PageShell } from "@/components/PageShell";
import { ResultsList } from "@/components/ResultsList";
import { findBySlug, questions } from "@/config/questions";
import { getVoteCounts } from "@/lib/ballot";
import { getPresetPercents } from "@/lib/presets";
import { scoreOptions } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export default async function SlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const questionId = findBySlug(slug);
  if (!questionId) {
    return (
      <PageShell>
        <p className="text-lg">העמוד לא נמצא</p>
      </PageShell>
    );
  }

  const question = questions[questionId];
  const optionIds = question.options.map((option) => option.id);
  const [counts, percents] = await Promise.all([
    getVoteCounts(questionId, optionIds),
    getPresetPercents(questionId),
  ]);
  const scored = scoreOptions(
    question.options.map((option, index) => ({
      id: option.id,
      label: option.label,
      votes: counts[option.id] ?? 0,
      presetPercent: percents[index] ?? 0,
    })),
  );

  return (
    <PageShell>
      <ResultsList title={question.resultsTitle} options={scored} votingOrder={optionIds} />
    </PageShell>
  );
}
