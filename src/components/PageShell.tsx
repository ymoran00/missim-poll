import { SiteHeader } from "@/components/Logo";

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-md flex-col px-5 py-6">{children}</main>
    </div>
  );
}
