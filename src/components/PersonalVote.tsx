"use client";

import { useEffect, useState } from "react";
import type { QuestionId } from "@/config/questions";

type Option = { id: string; label: string };

type Status =
  | { state: "invalid" }
  | { state: "idle" }
  | { state: "error" }
  | { state: "voted"; questionId: QuestionId; endsAt: number }
  | {
      state: "open";
      questionId: QuestionId;
      title: string;
      subtitle: string;
      options: Option[];
      endsAt: number;
    };

export function PersonalVote({ id }: { id: string }) {
  const [status, setStatus] = useState<Status | null>(id ? null : { state: "invalid" });
  const [now, setNow] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(`/api/personal/status?id=${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        const payload = (await response.json().catch(() => null)) as Status | { error?: string } | null;
        if (cancelled) return;
        setNow(Date.now());
        if (!response.ok || !payload || !("state" in payload)) {
          setStatus({ state: "error" });
          return;
        }
        setStatus(payload);
      } catch {
        if (!cancelled) setStatus({ state: "error" });
      }
    }

    const clock = window.setInterval(() => setNow(Date.now()), 250);
    const poll = window.setInterval(() => void load(), 1000);
    void load();
    return () => {
      cancelled = true;
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
  }, [id]);

  const view = visibleState(status, now);

  async function vote(optionId: string) {
    if (view !== "open" || !status || status.state !== "open") return;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: status.questionId, optionId, id }),
      });
      if (response.ok || response.status === 409) {
        setStatus({ state: "voted", questionId: status.questionId, endsAt: status.endsAt });
        return;
      }
      if (response.status === 403) {
        setStatus({ state: "idle" });
        return;
      }
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(payload?.error ?? "ההצבעה נכשלה");
    } catch {
      setError("ההצבעה נכשלה");
    } finally {
      setSending(false);
    }
  }

  if (view === "loading") return <div className="min-h-40" />;

  if (view === "invalid") {
    return (
      <p className="text-center text-lg font-medium text-red-600" role="alert">
        הקישור אינו נכון
      </p>
    );
  }

  if (view === "error") {
    return (
      <p className="text-center text-lg font-medium text-red-600" role="alert">
        ההצבעה נכשלה
      </p>
    );
  }

  if (view === "idle" || !status || status.state === "idle") {
    return <p className="text-center text-lg">אין הצבעה פעילה</p>;
  }

  if (view === "voted") {
    return (
      <p className="rounded-2xl bg-card px-4 py-8 text-center text-lg shadow-sm" role="status">
        תודה, ההצבעה נקלטה
      </p>
    );
  }

  if (status.state !== "open") return <p className="text-center text-lg">אין הצבעה פעילה</p>;

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-2 text-center">
        <h1 className="text-2xl font-semibold leading-snug">{status.title}</h1>
        <p className="text-base text-muted">{status.subtitle}</p>
      </header>
      <div className="flex flex-col gap-3">
        {status.options.map((option) => (
          <button
            key={option.id}
            type="button"
            className="min-h-14 rounded-2xl bg-accent px-4 text-lg font-medium text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60"
            disabled={sending}
            onClick={() => vote(option.id)}
          >
            {option.label}
          </button>
        ))}
        {sending ? (
          <p className="text-center text-lg text-muted" role="status">
            שולח...
          </p>
        ) : null}
        {error ? (
          <p className="text-center text-lg font-medium text-red-600" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function visibleState(status: Status | null, now: number) {
  if (!status) return "loading";
  if (status.state === "open" || status.state === "voted") {
    if (now > 0 && now >= status.endsAt) return "idle";
  }
  return status.state;
}
