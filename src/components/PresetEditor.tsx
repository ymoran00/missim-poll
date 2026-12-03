"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { PublicQuestion, QuestionId } from "@/config/questions";
import { percentsAreValid } from "@/lib/preset-rules";

type Saved = Record<QuestionId, Record<string, string>>;

export function PresetEditor({
  authed,
  questions,
  initial,
}: {
  authed: boolean;
  questions: PublicQuestion[];
  initial: Saved | null;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [draft, setDraft] = useState<Saved | null>(null);
  const values = draft ?? initial ?? emptyValues(questions);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<"login" | "save" | "reset" | null>(null);

  const totals = useMemo(() => {
    const next = {} as Record<QuestionId, { sum: number; ready: boolean }>;
    for (const question of questions) {
      const numbers = question.options.map((option) => parsePercent(values[question.id]?.[option.id]));
      const filled = numbers.every((value) => value !== null);
      const sum = numbers.reduce<number>((total, value) => total + (value ?? 0), 0);
      next[question.id] = {
        sum,
        ready: filled && percentsAreValid(numbers as number[]),
      };
    }
    return next;
  }, [questions, values]);

  const canSave = questions.every((question) => totals[question.id]?.ready);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setPending("login");
    setError("");
    try {
      const response = await fetch("/api/editor/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error ?? "הכניסה נכשלה");
        return;
      }
      setPassword("");
      router.refresh();
    } catch {
      setError("הכניסה נכשלה");
    } finally {
      setPending(null);
    }
  }

  async function save() {
    setPending("save");
    setError("");
    setMessage("");
    const body = Object.fromEntries(
      questions.map((question) => [
        question.id,
        Object.fromEntries(
          question.options.map((option) => [option.id, parsePercent(values[question.id]?.[option.id])]),
        ),
      ]),
    );

    try {
      const response = await fetch("/api/editor/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(payload?.error ?? "השמירה נכשלה");
        return;
      }
      setMessage("האחוזים נשמרו");
    } catch {
      setError("השמירה נכשלה");
    } finally {
      setPending(null);
    }
  }

  async function reset() {
    const confirmed = window.confirm("לאפס את כל ההצבעות בשני הסקרים? אי אפשר לבטל את הפעולה.");
    if (!confirmed) return;

    setPending("reset");
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/editor/reset", { method: "POST" });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(payload?.error ?? "האיפוס נכשל");
        return;
      }
      setMessage("כל ההצבעות אופסו");
    } catch {
      setError("האיפוס נכשל");
    } finally {
      setPending(null);
    }
  }

  if (!authed) {
    return (
      <form className="flex flex-col gap-4" onSubmit={login}>
        <h1 className="text-center text-2xl font-semibold">עדכון תוצאות</h1>
        <label className="flex flex-col gap-2 text-sm">
          סיסמה
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="min-h-12 rounded-xl border border-line bg-card px-3 text-base"
          />
        </label>
        {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
        <button
          type="submit"
          className="min-h-12 rounded-xl bg-accent text-white disabled:opacity-60"
          disabled={pending === "login" || password.length === 0}
        >
          כניסה
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-center text-2xl font-semibold">עדכון תוצאות</h1>
      {questions.map((question) => {
        const total = totals[question.id];
        const sum = total?.sum ?? 0;
        const sumIsValid = total?.ready ?? false;
        return (
          <section key={question.id} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{question.title}</h2>
            {question.options.map((option) => (
              <label key={option.id} className="flex items-center justify-between gap-3">
                <span>{option.label}</span>
                <input
                  inputMode="decimal"
                  value={values[question.id]?.[option.id] ?? ""}
                  onChange={(event) => {
                    const next = event.target.value;
                    setDraft((current) => {
                      const base = current ?? initial ?? emptyValues(questions);
                      return {
                        ...base,
                        [question.id]: { ...base[question.id], [option.id]: next },
                      };
                    });
                  }}
                  className="w-24 min-h-12 rounded-xl border border-line bg-card px-3 text-center text-base tabular-nums"
                />
              </label>
            ))}
            <p className={sumIsValid ? "text-sm text-muted" : "text-sm text-red-700"}>
              סכום: {formatSum(sum)}
            </p>
          </section>
        );
      })}

      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
      {message ? <p className="text-sm text-accent" role="status">{message}</p> : null}

      <div className="flex gap-3">
        <button
          type="button"
          className="min-h-12 flex-1 rounded-xl bg-accent text-white disabled:opacity-60"
          disabled={!canSave || pending !== null}
          onClick={save}
        >
          שמירה
        </button>
        <button
          type="button"
          className="min-h-12 flex-1 rounded-xl border border-line bg-card disabled:opacity-60"
          disabled={pending !== null}
          onClick={reset}
        >
          איפוס
        </button>
      </div>
    </div>
  );
}

function emptyValues(questions: PublicQuestion[]): Saved {
  const saved = {} as Saved;
  for (const question of questions) {
    saved[question.id] = Object.fromEntries(question.options.map((option) => [option.id, ""]));
  }
  return saved;
}

function parsePercent(raw: string | undefined): number | null {
  const trimmed = (raw ?? "").trim().replace(",", ".");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function formatSum(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}
