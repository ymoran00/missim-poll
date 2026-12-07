import { notFound } from "next/navigation";
import { DesktopShell } from "@/components/DesktopShell";
import { LaunchLogin } from "@/components/LaunchLogin";
import { LaunchScreen } from "@/components/LaunchScreen";
import { isQuestionId, questions } from "@/config/questions";
import { getTotalVotes } from "@/lib/ballot";
import { requireEditor } from "@/lib/editor-guard";

export const dynamic = "force-dynamic";

export default async function LaunchPage({
  params,
}: {
  params: Promise<{ questionId: string }>;
}) {
  const { questionId } = await params;
  if (!isQuestionId(questionId)) notFound();
  if (!(await requireEditor())) return <LaunchLogin />;

  const question = questions[questionId];
  const total = await getTotalVotes(questionId);

  return (
    <DesktopShell backHref="/launchme">
      <div className="flex flex-1 flex-col items-center">
        <h1 className="text-center text-5xl font-semibold leading-snug">{question.title}</h1>
        <LaunchScreen initial={total} questionId={questionId} />
      </div>
    </DesktopShell>
  );
}
