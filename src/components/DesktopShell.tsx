import { BackButton } from "@/components/BackButton";
import { SiteHeader } from "@/components/Logo";

export function DesktopShell({
  children,
  backHref,
  back = true,
}: {
  children: React.ReactNode;
  backHref?: string;
  back?: boolean;
}) {
  return (
    <div className="flex min-h-dvh min-w-[1024px] flex-col">
      <SiteHeader wide />
      <main className={`mx-auto flex w-full max-w-7xl flex-1 flex-col px-10 py-8 ${back ? "pb-24" : ""}`}>
        {children}
      </main>
      {back ? <BackButton href={backHref} /> : null}
    </div>
  );
}
