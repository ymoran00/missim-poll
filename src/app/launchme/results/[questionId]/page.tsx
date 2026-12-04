import { notFound } from "next/navigation";
import { DesktopShell } from "@/components/DesktopShell";
import { LaunchLogin } from "@/components/LaunchLogin";
import { ResultsList } from "@/components/ResultsList";
import { isQuestionId, questions } from "@/config/questions";
import { requireEditor } from "@/lib/editor-guard";
import { getQuestionResults } from "@/lib/results";

export const dynamic = "force-dynamic";

export default async function DesktopResultsPage({
  params,
}: {
  params: Promise<{ questionId: string }>;
}) {
  const { questionId } = await params;
  if (!isQuestionId(questionId)) notFound();
  if (!(await requireEditor())) return <LaunchLogin />;

  const question = questions[questionId];
  const { options } = await getQuestionResults(questionId);

  return (
    <DesktopShell backHref="/launchme">
      <ResultsList
        size="desktop"
        title={question.resultsTitle}
        options={options}
        votingOrder={question.options.map((option) => option.id)}
      />
    </DesktopShell>
  );
}
