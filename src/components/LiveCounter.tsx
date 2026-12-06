"use client";

import { useEffect, useRef, useState } from "react";
import type { QuestionId } from "@/config/questions";

export function LiveCounter({
  initial,
  questionId,
}: {
  initial: number;
  questionId: QuestionId;
}) {
  const [count, setCount] = useState(initial);
  const [viewerId] = useState(() => crypto.randomUUID().replace(/-/g, ""));
  const releaseTimer = useRef<{ questionId: QuestionId; timer: number } | null>(null);

  useEffect(() => {
    const pending = releaseTimer.current;
    if (pending?.questionId === questionId) {
      window.clearTimeout(pending.timer);
      releaseTimer.current = null;
    }

    const source = new EventSource(`/api/launch/${questionId}/stream?viewer=${viewerId}`);

    function onCount(event: MessageEvent<string>) {
      const next = Number(event.data);
      if (Number.isFinite(next)) setCount(next);
    }

    function release() {
      const body = JSON.stringify({ viewerId, active: false });
      const url = `/api/launch/${questionId}/presence`;
      try {
        if (navigator.sendBeacon(url, new Blob([body], { type: "application/json" }))) return;
      } catch {
        // fetch below still runs when the beacon is unavailable.
      }
      void fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
    }

    function leaveNow() {
      const queued = releaseTimer.current;
      if (queued?.questionId === questionId) {
        window.clearTimeout(queued.timer);
        releaseTimer.current = null;
      }
      source.close();
      release();
    }

    source.addEventListener("count", onCount);
    window.addEventListener("pagehide", leaveNow);
    return () => {
      window.removeEventListener("pagehide", leaveNow);
      source.removeEventListener("count", onCount);
      source.close();
      // Wait a turn so React's dev remount can cancel the release. Leaving the
      // page still closes voting immediately via pagehide, or on the next turn.
      releaseTimer.current = { questionId, timer: window.setTimeout(release, 0) };
    };
  }, [questionId, viewerId]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <p className="text-[10rem] font-bold leading-none text-accent tabular-nums">
        {count.toLocaleString("he-IL")}
      </p>
      <p className="mt-4 text-3xl text-muted">מספר מצביעים</p>
    </div>
  );
}
