import Link from "next/link";
import { DesktopShell } from "@/components/DesktopShell";
import { LaunchLogin } from "@/components/LaunchLogin";
import { requireEditor } from "@/lib/editor-guard";

const links = [
  { href: "/launchme/launch/q1", label: "הצבעה בקטגוריית יחידים" },
  { href: "/launchme/launch/q2", label: "הצבעה בקטגוריית חברות" },
  { href: "/launchme/results/q1", label: "תוצאות קטגוריית יחידים" },
  { href: "/launchme/results/q2", label: "תוצאות קטגוריית חברות" },
];

export default async function LaunchmePage() {
  if (!(await requireEditor())) return <LaunchLogin />;

  return (
    <DesktopShell>
      <div className="grid flex-1 grid-cols-2 content-center gap-8">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="flex min-h-44 items-center justify-center rounded-3xl bg-accent px-8 text-center text-3xl font-semibold text-white shadow-sm"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </DesktopShell>
  );
}
