import type { ScoredOption } from "@/lib/scoring";

export type RevealRow = ScoredOption & { value: number };

/**
 * `ranked` must be in final rank order. On a tie, bars still growing come first
 * (in voting order), then bars that reached their final percent (in final rank),
 * so the order at the end of the reveal is exactly `ranked`.
 */
export function revealRows(
  ranked: ScoredOption[],
  level: number,
  votingOrder: string[],
): RevealRow[] {
  const votingIndex = new Map(votingOrder.map((id, index) => [id, index]));
  const finalIndex = new Map(ranked.map((option, index) => [option.id, index]));

  return ranked
    .map((option) => ({ ...option, value: Math.min(option.percent, level) }))
    .sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      const aSettled = a.value === a.percent;
      const bSettled = b.value === b.percent;
      if (aSettled !== bSettled) return aSettled ? 1 : -1;
      const order = aSettled ? finalIndex : votingIndex;
      return (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
    });
}
