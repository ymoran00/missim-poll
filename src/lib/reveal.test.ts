import { describe, expect, it } from "vitest";
import { revealRows } from "./reveal";

// Final rank: b outranks a even though both round to 30%.
const ranked = [
  { id: "c", label: "c", percent: 40 },
  { id: "b", label: "b", percent: 30 },
  { id: "a", label: "a", percent: 30 },
];
const votingOrder = ["a", "b", "c"];

const ids = (level: number) => revealRows(ranked, level, votingOrder).map((row) => row.id);

describe("revealRows", () => {
  it("shows growing bars in voting order while they are tied", () => {
    expect(ids(0)).toEqual(["a", "b", "c"]);
    expect(ids(20)).toEqual(["a", "b", "c"]);
  });

  it("puts a bar that is still growing above settled bars it ties with", () => {
    expect(ids(30)).toEqual(["c", "b", "a"]);
    expect(ids(35)).toEqual(["c", "b", "a"]);
  });

  it("keeps a consistent order when growing and settled bars tie", () => {
    // a and b settle at 30 with b ranked first; c is still growing at 30 and
    // sits between them in voting order, which must not create a sort cycle.
    const mixed = [
      { id: "c", label: "c", percent: 40 },
      { id: "b", label: "b", percent: 30 },
      { id: "a", label: "a", percent: 30 },
    ];
    const rows = revealRows(mixed, 30, ["a", "c", "b"]).map((row) => row.id);
    expect(rows).toEqual(["c", "b", "a"]);
  });

  it("orders settled ties by final rank so the last frame does not jump", () => {
    expect(ids(40)).toEqual(["c", "b", "a"]);
    expect(ids(100)).toEqual(["c", "b", "a"]);
  });

  it("caps each bar at its own percent", () => {
    expect(revealRows(ranked, 35, votingOrder).map((row) => row.value)).toEqual([35, 30, 30]);
  });
});
