"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PersonalLinks } from "@/components/PersonalLinks";
import type { PublicQuestion } from "@/config/questions";
import type { ResultsSnapshot } from "@/lib/results";

export function OrganizerDashboard({
  questions,
  initial,
}: {
  questions: PublicQuestion[];
  initial: ResultsSnapshot;
}) {
  const [results, setResults] = useState(initial);

  useEffect(() => {
    const source = new EventSource("/api/editor/stream");

    function onResults(event: MessageEvent<string>) {
      try {
        setResults(JSON.parse(event.data) as ResultsSnapshot);
      } catch {
        // Ignore a malformed frame; the next change will resend the full snapshot.
      }
    }

    source.addEventListener("results", onResults);
    return () => {
      source.removeEventListener("results", onResults);
      source.close();
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-center text-2xl font-semibold">לוח בקרה</h1>

      {questions.map((question) => {
        const result = results[question.id];
        const percentById = new Map(result?.options.map((option) => [option.id, option.percent]));
        return (
          <section
            key={question.id}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4"
          >
            <h2 className="text-lg font-semibold">{question.title}</h2>
            <p className="flex items-center justify-between">
              <span className="text-muted">מספר מצביעים</span>
              <span className="text-xl font-semibold tabular-nums">
                {(result?.total ?? 0).toLocaleString("he-IL")}
              </span>
            </p>
            <ul className="flex flex-col gap-2 border-t border-line pt-3">
              {question.options.map((option) => (
                <li key={option.id} className="flex items-center justify-between">
                  <span>{option.label}</span>
                  <span className="tabular-nums">{percentById.get(option.id) ?? 0}%</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <PersonalLinks />

      <Link
        href="/dashboard/settings"
        className="flex min-h-12 items-center justify-center rounded-xl border border-line bg-card"
      >
        הגדרות
      </Link>
    </div>
  );
}
