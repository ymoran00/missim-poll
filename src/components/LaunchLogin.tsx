import { DesktopShell } from "@/components/DesktopShell";
import { EditorLogin } from "@/components/EditorLogin";

export function LaunchLogin({ back = true }: { back?: boolean }) {
  return (
    <DesktopShell back={back}>
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
        <EditorLogin title="כניסה למסך ההצגה" />
      </div>
    </DesktopShell>
  );
}
