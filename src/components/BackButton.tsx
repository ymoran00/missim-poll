"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

const className =
  "fixed bottom-6 right-6 rounded-2xl border-2 border-accent bg-card px-8 py-3 text-xl font-semibold text-accent shadow-sm";

export function BackButton({ href }: { href?: string }) {
  const router = useRouter();

  if (href) {
    return (
      <Link href={href} className={className}>
        חזור
      </Link>
    );
  }

  return (
    <button type="button" className={className} onClick={() => router.back()}>
      חזור
    </button>
  );
}
