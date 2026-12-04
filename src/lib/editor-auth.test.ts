import { describe, expect, it } from "vitest";
import { editorSessionToken, isEditorToken, safeEqual } from "./editor-auth";

describe("isEditorToken", () => {
  const token = editorSessionToken("hunter2");

  it("accepts the token issued for the current password", () => {
    expect(isEditorToken(token, "hunter2")).toBe(true);
  });

  it("rejects a token issued for a different password", () => {
    expect(isEditorToken(token, "hunter3")).toBe(false);
  });

  it("rejects the raw password used as a token", () => {
    expect(isEditorToken("hunter2", "hunter2")).toBe(false);
  });

  it("rejects when the token or the configured password is missing", () => {
    expect(isEditorToken(undefined, "hunter2")).toBe(false);
    expect(isEditorToken("", "hunter2")).toBe(false);
    expect(isEditorToken(token, undefined)).toBe(false);
    expect(isEditorToken(token, "")).toBe(false);
  });
});

describe("safeEqual", () => {
  it("compares strings of different lengths without throwing", () => {
    expect(safeEqual("a", "a-much-longer-string")).toBe(false);
    expect(safeEqual("same", "same")).toBe(true);
  });
});
