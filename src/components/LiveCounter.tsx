"use client";

import { useEffect, useRef, useState } from "react";
import type { QuestionId } from "@/config/questions";

function newViewerId() {
  return crypto.randomUUID().replace(/-/g, "");
}

export function LiveCounter({
  initial,
  questionId,
}: {
  initial: number;
  questionId: QuestionId;
}) {
  const [count, setCount] = useState(initial);
  const [viewerId] = useState(newViewerId);
  const releaseTimer = useRef<{ questionId: QuestionId; timer: number } | null>(null);

  useEffect(() => {
    const pending = releaseTimer.current;
    if (pending?.questionId === questionId) {
      window.clearTimeout(pending.timer);
      releaseTimer.current = null;
    }

    let viewer = viewerId;
    let source = connect();

    function connect() {
      const next = new EventSource(`/api/launch/${questionId}/stream?viewer=${viewer}`);
      next.addEventListener("count", onCount);
      return next;
    }

    function onCount(event: MessageEvent<string>) {
      const next = Number(event.data);
      if (Number.isFinite(next)) setCount(next);
    }

    function release() {
      const body = JSON.stringify({ viewerId: viewer, active: false });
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

    // A page restored from the back/forward cache does not rerun effects, and
    // pagehide already released its viewer. A fresh id keeps a late release
    // beacon from closing the new claim.
    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      source.removeEventListener("count", onCount);
      source.close();
      viewer = newViewerId();
      source = connect();
    }

    window.addEventListener("pagehide", leaveNow);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pagehide", leaveNow);
      window.removeEventListener("pageshow", onPageShow);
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
