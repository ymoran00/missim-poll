import { describe, expect, it } from "vitest";
import { createPersonalId, isAuthenticPersonalId, personalCheckChar } from "./personal-id";

const SECRET = "test-voter-secret";

describe("personal ids", () => {
  it("builds an 8 character id whose last character checks the first seven", () => {
    const id = createPersonalId(SECRET);
    expect(id).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    expect(id[7]).toBe(personalCheckChar(id.slice(0, 7), SECRET));
    expect(isAuthenticPersonalId(id, SECRET)).toBe(true);
  });

  it("rejects a missing, mistyped, or differently signed id", () => {
    const id = createPersonalId(SECRET);
    expect(isAuthenticPersonalId(undefined, SECRET)).toBe(false);
    expect(isAuthenticPersonalId(id.slice(0, 7), SECRET)).toBe(false);
    expect(isAuthenticPersonalId(`${id}X`, SECRET)).toBe(false);
    expect(isAuthenticPersonalId(`${id.slice(0, 6)}0${id[7]}`, SECRET)).toBe(false);
    expect(isAuthenticPersonalId(id.slice(0, 7) + (id[7] === "A" ? "B" : "A"), SECRET)).toBe(false);
    expect(isAuthenticPersonalId(id, "other-server-secret")).toBe(false);
  });
});
