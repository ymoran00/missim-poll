"use client";

import { useEffect, useState } from "react";
import type { QuestionId } from "@/config/questions";

export function LiveCounter({
  initial,
  questionId,
}: {
  initial: number;
  questionId: QuestionId;
}) {
  const [count, setCount] = useState(initial);

  useEffect(() => {
    const source = new EventSource(`/api/launch/${questionId}/stream`);

    function onCount(event: MessageEvent<string>) {
      const next = Number(event.data);
      if (Number.isFinite(next)) setCount(next);
    }

    source.addEventListener("count", onCount);
    return () => {
      source.removeEventListener("count", onCount);
      source.close();
    };
  }, [questionId]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <p className="text-[10rem] font-bold leading-none text-accent tabular-nums">
        {count.toLocaleString("he-IL")}
      </p>
      <p className="mt-4 text-3xl text-muted">מספר מצביעים</p>
    </div>
  );
}
