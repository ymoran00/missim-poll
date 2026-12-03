import type { ScoredOption } from "@/lib/scoring";

export function ResultsList({
  title,
  options,
}: {
  title: string;
  options: ScoredOption[];
}) {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-center text-2xl font-semibold leading-snug">{title}</h1>
      <ol className="flex flex-col gap-4">
        {options.map((option, index) => (
          <li key={option.id} className="rounded-2xl bg-card px-4 py-4 shadow-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-lg font-medium">
                <span className="ms-2 text-muted">{index + 1}.</span>
                {option.label}
              </span>
              <span className="text-lg font-semibold tabular-nums">{option.percent}%</span>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${option.percent}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
