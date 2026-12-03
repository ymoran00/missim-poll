import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const EDITOR_COOKIE = "editor_session";
const TOKEN_MESSAGE = "missim-poll-editor-v1";
export const EDITOR_MAX_AGE = 60 * 60 * 24 * 30;

export function editorSessionToken(password: string) {
  return createHmac("sha256", password).update(TOKEN_MESSAGE).digest("hex");
}

export function safeEqual(left: string, right: string) {
  return timingSafeEqual(
    createHash("sha256").update(left).digest(),
    createHash("sha256").update(right).digest(),
  );
}

export function isEditorToken(token: string | undefined, password: string | undefined) {
  if (!token || !password) return false;
  return safeEqual(token, editorSessionToken(password));
}
