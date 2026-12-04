import { siteTitle } from "@/config/site";

export function Logo({ className = "h-14 w-14 shrink-0" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo.svg" alt="רשות המסים" className={className} />
  );
}

export function SiteHeader({ wide = false }: { wide?: boolean }) {
  return (
    <header className="border-b-4 border-accent bg-card">
      <div
        className={
          wide
            ? "mx-auto flex w-full max-w-7xl items-center gap-5 px-10 py-6"
            : "mx-auto flex w-full max-w-md items-center gap-3 px-5 py-4"
        }
      >
        <Logo className={wide ? "h-20 w-20 shrink-0" : undefined} />
        <p
          className={
            wide
              ? "text-2xl font-semibold leading-snug text-accent"
              : "text-base font-semibold leading-snug text-accent"
          }
        >
          {siteTitle}
        </p>
      </div>
    </header>
  );
}
