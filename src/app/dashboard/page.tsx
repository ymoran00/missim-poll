import { EditorLogin } from "@/components/EditorLogin";
import { OrganizerDashboard } from "@/components/OrganizerDashboard";
import { PageShell } from "@/components/PageShell";
import { publicQuestions } from "@/config/questions";
import { requireEditor } from "@/lib/editor-guard";
import { getResultsSnapshot } from "@/lib/results";

export const dynamic = "force-dynamic";

export default async function TozaotPage() {
  const authed = await requireEditor();

  return (
    <PageShell>
      {authed ? (
        <OrganizerDashboard questions={publicQuestions()} initial={await getResultsSnapshot()} />
      ) : (
        <EditorLogin title="לוח בקרה" />
      )}
    </PageShell>
  );
}
