"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { QuestionId } from "@/config/questions";
import { clientDeadline, parseRoundStamp, remainingSeconds } from "@/lib/countdown";

export function LaunchScreen({
  initial,
  questionId,
}: {
  initial: number;
  questionId: QuestionId;
}) {
  const [count, setCount] = useState(initial);
  const [phase, setPhase] = useState<"loading" | "running" | "ended">("loading");
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(0);
  const appliedEnds = useRef<number | null>(null);
  const [extending, setExtending] = useState(false);
  const [error, setError] = useState("");

  const syncRound = useCallback((endsAt: number, serverNow: number) => {
    if (appliedEnds.current === endsAt) return;
    appliedEnds.current = endsAt;
    const clientNow = Date.now();
    const nextDeadline = clientDeadline(endsAt, serverNow, clientNow);
    setDeadline(nextDeadline);
    setNow(clientNow);
    const running = nextDeadline > clientNow;
    setPhase(running ? "running" : "ended");
    if (running) setError("");
  }, []);

  useEffect(() => {
    appliedEnds.current = null;
    const state = { source: null as EventSource | null, cancelled: false };

    function onCount(event: MessageEvent<string>) {
      const next = Number(event.data);
      if (Number.isFinite(next)) setCount(next);
    }

    function onRound(event: MessageEvent<string>) {
      const stamp = parseRoundStamp(event.data, Date.now());
      if (!stamp) return;
      syncRound(stamp.endsAt, stamp.serverNow);
    }

    async function start() {
      try {
        const response = await fetch(`/api/launch/${questionId}/round`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "open" }),
        });
        const payload = (await response.json().catch(() => null)) as {
          status?: string;
          endsAt?: number;
          serverNow?: number;
          error?: string;
        } | null;
        if (state.cancelled) return;
        if (
          response.ok &&
          payload?.status === "running" &&
          Number.isFinite(payload.endsAt) &&
          Number.isFinite(payload.serverNow)
        ) {
          syncRound(payload.endsAt ?? 0, payload.serverNow ?? 0);
        } else if (response.ok && payload?.status === "ended") {
          syncRound(0, Date.now());
        } else {
          setPhase("ended");
          setError(payload?.error ?? "ההצבעה נכשלה");
        }
      } catch {
        if (!state.cancelled) {
          setPhase("ended");
          setError("ההצבעה נכשלה");
        }
      }

      if (state.cancelled) return;
      const source = new EventSource(`/api/launch/${questionId}/stream`);
      source.addEventListener("count", onCount);
      source.addEventListener("round", onRound);
      state.source = source;
    }

    const clock = window.setInterval(() => setNow(Date.now()), 250);
    function onVisible() {
      if (document.visibilityState === "visible") setNow(Date.now());
    }
    document.addEventListener("visibilitychange", onVisible);
    void start();
    return () => {
      state.cancelled = true;
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", onVisible);
      state.source?.removeEventListener("count", onCount);
      state.source?.removeEventListener("round", onRound);
      state.source?.close();
    };
  }, [questionId, syncRound]);

  const ended = phase === "ended" || (phase === "running" && now >= deadline && now > 0);
  const remainingSec = phase === "running" && !ended ? remainingSeconds(deadline, now) : 0;

  async function extend() {
    setExtending(true);
    setError("");
    try {
      const response = await fetch(`/api/launch/${questionId}/round`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "extend" }),
      });
      const payload = (await response.json().catch(() => null)) as {
        status?: string;
        endsAt?: number;
        serverNow?: number;
        error?: string;
      } | null;
      if (
        response.ok &&
        payload?.status === "running" &&
        Number.isFinite(payload.endsAt) &&
        Number.isFinite(payload.serverNow)
      ) {
        syncRound(payload.endsAt ?? 0, payload.serverNow ?? 0);
        return;
      }
      setError(payload?.error ?? "ההצבעה נכשלה");
    } catch {
      setError("ההצבעה נכשלה");
    } finally {
      setExtending(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10">
      <div className="flex flex-col items-center">
        <p className="text-[10rem] font-bold leading-none text-accent tabular-nums">
          {count.toLocaleString("he-IL")}
        </p>
        <p className="mt-4 text-3xl text-muted">מספר מצביעים</p>
      </div>

      {phase === "loading" ? null : ended ? (
        <div className="flex flex-col items-center gap-6">
          <p className="text-center text-5xl font-semibold">ההצבעה הסתיימה</p>
          <button
            type="button"
            className="min-h-16 rounded-2xl bg-accent px-10 text-3xl font-semibold text-white shadow-sm disabled:opacity-60"
            disabled={extending}
            onClick={() => void extend()}
          >
            הוסף דקה
          </button>
        </div>
      ) : (
        <p
          className={`text-7xl font-bold tabular-nums ${remainingSec <= 10 ? "text-red-600" : "text-foreground"}`}
        >
          {formatClock(remainingSec)}
        </p>
      )}

      {error ? (
        <p className="text-center text-2xl font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
