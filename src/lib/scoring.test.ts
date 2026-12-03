import { describe, expect, it } from "vitest";
import { evenSplit, scoreOptions, type ScoreInput } from "./scoring";

function options(
  rows: Array<[string, number, number]>,
): ScoreInput[] {
  return rows.map(([id, votes, presetPercent]) => ({
    id,
    label: id,
    votes,
    presetPercent,
  }));
}

describe("evenSplit", () => {
  it("gives the extra points to the earliest options", () => {
    expect(evenSplit(3)).toEqual([34, 33, 33]);
  });
});

describe("scoreOptions", () => {
  it("uses only the preset when nobody has voted", () => {
    const scored = scoreOptions(options([
      ["a", 0, 50],
      ["b", 0, 30],
      ["c", 0, 20],
    ]));

    expect(scored).toEqual([
      { id: "a", label: "a", percent: 50 },
      { id: "b", label: "b", percent: 30 },
      { id: "c", label: "c", percent: 20 },
    ]);
  });

  it("keeps the original order when scores tie", () => {
    const scored = scoreOptions(options([
      ["a", 0, 40],
      ["b", 0, 40],
      ["c", 0, 20],
    ]));

    expect(scored.map((option) => option.id)).toEqual(["a", "b", "c"]);
    expect(scored.map((option) => option.percent)).toEqual([40, 40, 20]);
  });

  it("ranks by the combined score and rounds with the largest remainder", () => {
    const scored = scoreOptions(options([
      ["a", 1, 1],
      ["b", 1, 1],
      ["c", 1, 98],
    ]));

    expect(scored.map((option) => option.id)).toEqual(["c", "a", "b"]);
    expect(scored.map((option) => option.percent)).toEqual([66, 17, 17]);
    expect(scored.reduce((sum, option) => sum + option.percent, 0)).toBe(100);
  });

  it("weights a unanimous vote as half of the final score", () => {
    const scored = scoreOptions(options([
      ["a", 0, 10],
      ["b", 10, 10],
      ["c", 0, 80],
    ]));

    expect(scored).toEqual([
      { id: "b", label: "b", percent: 55 },
      { id: "c", label: "c", percent: 40 },
      { id: "a", label: "a", percent: 5 },
    ]);
  });
});
