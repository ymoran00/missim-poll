"use client";

import { useState } from "react";

export function PersonalLinks() {
  const [count, setCount] = useState("20");
  const [links, setLinks] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setPending(true);
    setError("");
    setCopied(false);
    try {
      const response = await fetch("/api/editor/personal-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: Number(count) }),
      });
      const payload = (await response.json().catch(() => null)) as {
        links?: string[];
        error?: string;
      } | null;
      if (!response.ok || !payload?.links) {
        setError(payload?.error ?? "יצירת הקישורים נכשלה");
        return;
      }
      setLinks(payload.links);
    } catch {
      setError("יצירת הקישורים נכשלה");
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(links.join("\n"));
      setCopied(true);
    } catch {
      setError("ההעתקה נכשלה");
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
      <h2 className="text-lg font-semibold">קישורים אישיים</h2>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-muted">
          כמות
          <input
            type="number"
            min={1}
            max={200}
            inputMode="numeric"
            dir="ltr"
            className="w-20 rounded-lg border border-line bg-background px-2 py-1 text-foreground"
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="min-h-10 rounded-xl bg-accent px-4 font-medium text-white disabled:opacity-60"
          disabled={pending}
          onClick={() => void generate()}
        >
          צור
        </button>
      </div>
      {links.length > 0 ? (
        <>
          <textarea
            readOnly
            dir="ltr"
            className="min-h-40 w-full rounded-lg border border-line bg-background p-2 text-left text-sm"
            value={links.join("\n")}
          />
          <button
            type="button"
            className="min-h-10 rounded-xl border border-line"
            onClick={() => void copy()}
          >
            {copied ? "הועתק" : "העתקה"}
          </button>
        </>
      ) : null}
      {error ? (
        <p className="text-center font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
