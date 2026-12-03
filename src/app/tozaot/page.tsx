import { PageShell } from "@/components/PageShell";
import { PresetEditor } from "@/components/PresetEditor";
import { publicQuestions } from "@/config/questions";
import { requireEditor } from "@/lib/editor-guard";
import { getSavedPresets } from "@/lib/presets";

export const dynamic = "force-dynamic";

export default async function TozaotPage() {
  const authed = await requireEditor();
  const initial = authed ? await getSavedPresets() : null;

  return (
    <PageShell>
      <PresetEditor authed={authed} questions={publicQuestions()} initial={initial} />
    </PageShell>
  );
}
