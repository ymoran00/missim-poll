export type ScoreInput = {
  id: string;
  label: string;
  votes: number;
  presetPercent: number;
};

export type ScoredOption = {
  id: string;
  label: string;
  percent: number;
};

export function evenSplit(count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(100 / count);
  const extra = 100 - base * count;
  return Array.from({ length: count }, (_, index) => base + (index < extra ? 1 : 0));
}

export function scoreOptions(options: ScoreInput[]): ScoredOption[] {
  const totalVotes = options.reduce((sum, option) => sum + option.votes, 0);
  const ranked = options.map((option, index) => {
    const votePct =
      totalVotes === 0 ? option.presetPercent : (option.votes / totalVotes) * 100;
    const raw =
      totalVotes === 0 ? option.presetPercent : 0.5 * votePct + 0.5 * option.presetPercent;
    return { id: option.id, label: option.label, index, raw };
  });

  const percents = largestRemainder(ranked.map((option) => option.raw));

  return ranked
    .map((option, index) => ({ ...option, percent: percents[index] ?? 0 }))
    .sort((a, b) => b.raw - a.raw || a.index - b.index)
    .map(({ id, label, percent }) => ({ id, label, percent }));
}

function largestRemainder(values: number[]): number[] {
  const floors = values.map((value) => Math.floor(value + 1e-9));
  let leftover = 100 - floors.reduce((sum, value) => sum + value, 0);
  const byFraction = values
    .map((value, index) => ({
      index,
      fraction: value - Math.floor(value + 1e-9),
    }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  const result = [...floors];
  let cursor = 0;
  while (leftover > 0 && byFraction.length > 0) {
    const target = byFraction[cursor % byFraction.length];
    result[target.index] = (result[target.index] ?? 0) + 1;
    leftover -= 1;
    cursor += 1;
  }

  return result;
}
