import { DesktopShell } from "@/components/DesktopShell";
import { LaunchLogin } from "@/components/LaunchLogin";
import { PrintForm } from "@/components/PrintForm";
import { requireEditor } from "@/lib/editor-guard";

export const dynamic = "force-dynamic";

export default async function PrintPage() {
  if (!(await requireEditor())) return <LaunchLogin back={false} />;

  return (
    <DesktopShell back={false}>
      <div className="flex flex-1 items-center">
        <PrintForm />
      </div>
    </DesktopShell>
  );
}
