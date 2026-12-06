"use client";

import { useSyncExternalStore, useState } from "react";
import { useVisitorData } from "@fingerprint/react";
import type { QuestionId } from "@/config/questions";
import { voteStorageKey } from "@/lib/keys";

type Option = { id: string; label: string };

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  for (const listener of listeners) listener();
}

function readVoted(questionId: QuestionId, ballotToken: string) {
  try {
    return localStorage.getItem(voteStorageKey(questionId, ballotToken)) === "1";
  } catch {
    return false;
  }
}

const DEVICE_ID_KEY = "device-id";

// Used when the Fingerprint agent cannot load, e.g. behind a DNS ad blocker.
// Weaker than a fingerprint: clearing storage yields a new id.
function deviceId() {
  try {
    const stored = localStorage.getItem(DEVICE_ID_KEY);
    if (stored) return stored;
  } catch {
    // Without storage the id still lasts for this vote.
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const created = `d_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
  try {
    localStorage.setItem(DEVICE_ID_KEY, created);
  } catch {
    // See above.
  }
  return created;
}

function rememberVote(questionId: QuestionId, ballotToken: string) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key === `voted:${questionId}` || key?.startsWith(`voted:${questionId}:`)) localStorage.removeItem(key);
    }
    localStorage.setItem(voteStorageKey(questionId, ballotToken), "1");
  } catch {
    // Storage only hides the buttons. The server rejects the same fingerprint.
  }
  emit();
}

export function SurveyQuestion({
  questionId,
  ballotToken,
  title,
  subtitle,
  options,
}: {
  questionId: QuestionId;
  ballotToken: string;
  title: string;
  subtitle: string;
  options: Option[];
}) {
  const alreadyVoted = useSyncExternalStore(
    subscribe,
    () => readVoted(questionId, ballotToken),
    () => false,
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<"" | "recorded" | "duplicate">("");
  const { getData } = useVisitorData({ immediate: false });

  async function vote(optionId: string) {
    setSending(true);
    setError("");

    try {
      const fpData = await getData().catch(() => null);
      const visitorId = fpData?.visitor_id || deviceId();
      const response = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, optionId, visitorId }),
      });

      if (response.status === 409) {
        setOutcome("duplicate");
        return;
      }

      if (response.ok) {
        rememberVote(questionId, ballotToken);
        setOutcome("recorded");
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

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-2 text-center">
        <h1 className="text-2xl font-semibold leading-snug">{title}</h1>
        <p className="text-base text-muted">{subtitle}</p>
      </header>

      {alreadyVoted || outcome === "recorded" ? (
        <p className="rounded-2xl bg-card px-4 py-8 text-center text-lg shadow-sm" role="status">
          תודה, ההצבעה נקלטה
        </p>
      ) : outcome === "duplicate" ? (
        <p className="rounded-2xl bg-card px-4 py-8 text-center text-lg font-medium text-red-600 shadow-sm" role="alert">
          הצבעה ממכשיר זה כבר נקלטה
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {options.map((option) => (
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
      )}
    </section>
  );
}
