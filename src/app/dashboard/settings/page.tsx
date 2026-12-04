import Link from "next/link";
import { EditorLogin } from "@/components/EditorLogin";
import { PageShell } from "@/components/PageShell";
import { PresetEditor } from "@/components/PresetEditor";
import { publicQuestions } from "@/config/questions";
import { requireEditor } from "@/lib/editor-guard";
import { getSavedPresets } from "@/lib/presets";

export const dynamic = "force-dynamic";

export default async function TozaotSettingsPage() {
  const authed = await requireEditor();

  return (
    <PageShell>
      {authed ? (
        <div className="flex flex-col gap-6">
          <PresetEditor questions={publicQuestions()} initial={await getSavedPresets()} />
          <Link
            href="/dashboard"
            className="flex min-h-12 items-center justify-center rounded-xl border border-line bg-card"
          >
            חזרה
          </Link>
        </div>
      ) : (
        <EditorLogin title="עדכון תוצאות" />
      )}
    </PageShell>
  );
}
