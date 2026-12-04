import { describe, expect, it } from "vitest";
import { parsePresetBody, percentsAreValid } from "./preset-rules";

describe("percentsAreValid", () => {
  it("accepts whole and two-decimal values that sum to exactly 100", () => {
    expect(percentsAreValid([50, 30, 20])).toBe(true);
    expect(percentsAreValid([33.33, 33.33, 33.34])).toBe(true);
    expect(percentsAreValid([100, 0, 0])).toBe(true);
  });

  it("rejects sums that are off by any amount", () => {
    expect(percentsAreValid([50, 30, 19.99])).toBe(false);
    expect(percentsAreValid([50, 30, 20.001])).toBe(false);
    expect(percentsAreValid([50, 50, 1])).toBe(false);
  });

  it("rejects more than two decimal places even when the sum works", () => {
    expect(percentsAreValid([33.333, 33.333, 33.334])).toBe(false);
  });

  it("rejects negative, out-of-range, non-finite and empty input", () => {
    expect(percentsAreValid([120, -20, 0])).toBe(false);
    expect(percentsAreValid([101, 0, -1])).toBe(false);
    expect(percentsAreValid([Number.NaN, 50, 50])).toBe(false);
    expect(percentsAreValid([Number.POSITIVE_INFINITY, 0, 0])).toBe(false);
    expect(percentsAreValid([])).toBe(false);
  });
});

const valid = {
  q1: { ashdod: 50, jerusalem: 30, ta1: 20 },
  q2: { ta_center: 34, nof_hagalil: 33, maam_rehovot: 33 },
};

describe("parsePresetBody", () => {
  it("returns the values for every question", () => {
    expect(parsePresetBody(valid)).toEqual({ ok: true, values: valid });
  });

  it("drops fields that are not known options", () => {
    const result = parsePresetBody({ ...valid, q1: { ...valid.q1, extra: 999 }, q3: {} });
    expect(result).toEqual({ ok: true, values: valid });
  });

  it("rejects a body missing a question or an option", () => {
    expect(parsePresetBody({ q1: valid.q1 })).toEqual({ ok: false });
    expect(parsePresetBody({ ...valid, q1: { ashdod: 50, jerusalem: 50 } })).toEqual({ ok: false });
  });

  it("rejects numeric strings", () => {
    expect(parsePresetBody({ ...valid, q1: { ...valid.q1, ta1: "20" } })).toEqual({ ok: false });
  });

  it("rejects a question whose percents do not sum to 100", () => {
    expect(parsePresetBody({ ...valid, q2: { ta_center: 40, nof_hagalil: 33, maam_rehovot: 33 } }))
      .toEqual({ ok: false });
  });

  it("rejects non-object bodies", () => {
    expect(parsePresetBody(null)).toEqual({ ok: false });
    expect(parsePresetBody("q1")).toEqual({ ok: false });
    expect(parsePresetBody({ q1: null, q2: valid.q2 })).toEqual({ ok: false });
  });
});
