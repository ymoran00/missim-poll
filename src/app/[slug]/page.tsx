import { PageShell } from "@/components/PageShell";
import { ResultsList } from "@/components/ResultsList";
import { SurveyQuestion } from "@/components/SurveyQuestion";
import { findBySlug, questions } from "@/config/questions";
import { getBallotToken, getVoteCounts } from "@/lib/ballot";
import { getPresetPercents } from "@/lib/presets";
import { scoreOptions } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export default async function SlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const match = findBySlug(slug);
  if (!match) {
    return (
      <PageShell>
        <p className="text-lg">העמוד לא נמצא</p>
      </PageShell>
    );
  }

  const question = questions[match.id];

  if (match.kind === "vote") {
    const ballotToken = await getBallotToken();
    return (
      <PageShell>
        <SurveyQuestion
          questionId={match.id}
          ballotToken={ballotToken}
          title={question.title}
          subtitle={question.subtitle}
          options={question.options.map((option) => ({
            id: option.id,
            label: option.label,
          }))}
        />
      </PageShell>
    );
  }

  const optionIds = question.options.map((option) => option.id);
  const [counts, percents] = await Promise.all([
    getVoteCounts(match.id, optionIds),
    getPresetPercents(match.id),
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
