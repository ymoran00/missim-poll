"use client";

import { useState } from "react";
import { QR_COUNT_MAX, QR_PER_PAGE_OPTIONS } from "@/lib/qr-grid";

export function PrintForm() {
  const [count, setCount] = useState("300");
  const [perPage, setPerPage] = useState("8");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    const parsed = Number(count);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > QR_COUNT_MAX) {
      setError("number of QRs must be between 1 and 10000");
      return;
    }

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: parsed, perPage: Number(perPage) }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error ?? "Could not generate the PDF");
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "qrs.pdf";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not generate the PDF");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      dir="ltr"
      className="mx-auto flex w-full max-w-4xl flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        void generate();
      }}
    >
      <div className="grid grid-cols-2 gap-8">
        <label className="flex flex-col gap-3 text-xl font-medium">
          number of QRs
          <input
            type="number"
            name="count"
            min={1}
            max={QR_COUNT_MAX}
            step={1}
            inputMode="numeric"
            required
            value={count}
            disabled={pending}
            onChange={(event) => setCount(event.target.value)}
            className="min-h-14 rounded-xl border border-line bg-card px-4 text-2xl"
          />
        </label>
        <label className="flex flex-col gap-3 text-xl font-medium">
          QRs per page
          <select
            name="perPage"
            value={perPage}
            disabled={pending}
            onChange={(event) => setPerPage(event.target.value)}
            className="min-h-14 rounded-xl border border-line bg-card px-4 text-2xl"
          >
            {QR_PER_PAGE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="min-h-14 rounded-xl bg-accent text-xl font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Generating…" : "Generate"}
      </button>
      {error ? (
        <p className="text-lg font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
