"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { revealRows } from "@/lib/reveal";
import type { ScoredOption } from "@/lib/scoring";

const START_DELAY_MS = 300;
const GROW_DURATION_MS = 8000;
const REORDER_DURATION_MS = 600;

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function ResultsList({
  title,
  options,
  votingOrder,
  size = "mobile",
}: {
  title: string;
  options: ScoredOption[];
  votingOrder: string[];
  size?: "mobile" | "desktop";
}) {
  const desktop = size === "desktop";
  const [progress, setProgress] = useState(0);
  const done = progress >= 1;

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now + START_DELAY_MS;
      const t = reducedMotion
        ? 1
        : Math.min(1, Math.max(0, (now - start) / GROW_DURATION_MS));
      setProgress(t);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const maxPercent = Math.max(0, ...options.map((option) => option.percent));
  const level = maxPercent * easeInOutCubic(progress);
  const rows = revealRows(options, level, votingOrder);
  const orderKey = rows.map((row) => row.id).join("|");

  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const prevTops = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    for (const [id, el] of rowRefs.current) {
      const top = el.offsetTop;
      const prev = prevTops.current.get(id);
      prevTops.current.set(id, top);
      if (prev === undefined || prev === top) continue;
      el.animate(
        [{ transform: `translateY(${prev - top}px)` }, { transform: "translateY(0)" }],
        { duration: REORDER_DURATION_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
  }, [orderKey]);

  return (
    <section className={desktop ? "flex flex-1 flex-col gap-10" : "flex flex-col gap-6"}>
      <h1
        className={
          desktop
            ? "text-center text-5xl font-semibold leading-snug"
            : "text-center text-2xl font-semibold leading-snug"
        }
      >
        {title}
      </h1>
      <ol className={desktop ? "flex flex-1 flex-col justify-center gap-8" : "flex flex-col gap-4"}>
        {rows.map((option, index) => (
          <li
            key={option.id}
            ref={(el) => {
              if (el) rowRefs.current.set(option.id, el);
              else rowRefs.current.delete(option.id);
            }}
            className={`${
              desktop ? "rounded-3xl bg-card px-8 py-6 shadow-sm" : "rounded-2xl bg-card px-4 py-4 shadow-sm"
            } transition-opacity duration-700 ${done && option.percent < maxPercent ? "opacity-50" : ""}`}
          >
            <div className="flex items-baseline justify-between gap-6">
              <span className={desktop ? "text-4xl font-medium" : "text-lg font-medium"}>
                <span className={desktop ? "ms-3 text-muted" : "ms-2 text-muted"}>{index + 1}.</span>
                {option.label}
              </span>
              <span
                className={
                  desktop
                    ? "text-4xl font-semibold tabular-nums"
                    : "text-lg font-semibold tabular-nums"
                }
              >
                {Math.round(option.value)}%
              </span>
            </div>
            <div
              className={
                desktop
                  ? "mt-5 h-8 overflow-hidden rounded-full bg-line"
                  : "mt-3 h-3 overflow-hidden rounded-full bg-line"
              }
            >
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${option.value}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
