"use client";

import { useEffect, useSyncExternalStore, useState } from "react";
import FingerprintJS from "@fingerprintjs/fingerprintjs";
import type { QuestionId } from "@/config/questions";
import { voteStorageKey } from "@/lib/keys";

let visitorIdPromise: Promise<string> | null = null;

function loadVisitorId() {
  if (!visitorIdPromise) {
    visitorIdPromise = FingerprintJS.load()
      .then((fp) => fp.get())
      .then((result) => {
        if (!result.visitorId) throw new Error("missing visitor id");
        return result.visitorId;
      })
      .catch((error: unknown) => {
        visitorIdPromise = null;
        throw error;
      });
  }
  return visitorIdPromise;
}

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

  useEffect(() => {
    void loadVisitorId().catch(() => {});
  }, []);

  async function vote(optionId: string) {
    setSending(true);
    setError("");

    try {
      const visitorId = await loadVisitorId();
      const response = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, optionId, visitorId }),
      });

      if (response.ok || response.status === 409) {
        rememberVote(questionId, ballotToken);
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

      {alreadyVoted ? (
        <p className="rounded-2xl bg-card px-4 py-8 text-center text-lg shadow-sm" role="status">
          תודה, ההצבעה נקלטה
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
