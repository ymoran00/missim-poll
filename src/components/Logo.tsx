import { siteTitle } from "@/config/site";

export function Logo() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo.svg" alt="רשות המסים" className="h-14 w-14 shrink-0" />
  );
}

export function SiteHeader() {
  return (
    <header className="border-b-4 border-accent bg-card">
      <div className="mx-auto flex w-full max-w-md items-center gap-3 px-5 py-4">
        <Logo />
        <p className="text-base font-semibold leading-snug text-accent">{siteTitle}</p>
      </div>
    </header>
  );
}
