import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const PERSONAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BODY_LENGTH = 7;

export function personalCheckChar(body: string, secret: string): string {
  const digest = createHmac("sha256", secret).update(body).digest();
  return PERSONAL_ALPHABET[digest[0] % PERSONAL_ALPHABET.length];
}

export function hasPersonalIdShape(value: unknown): value is string {
  if (typeof value !== "string" || value.length !== BODY_LENGTH + 1) return false;
  for (const char of value) {
    if (!PERSONAL_ALPHABET.includes(char)) return false;
  }
  return true;
}

export function createPersonalId(secret: string): string {
  let body = "";
  for (let i = 0; i < BODY_LENGTH; i++) body += PERSONAL_ALPHABET[randomInt(PERSONAL_ALPHABET.length)];
  return body + personalCheckChar(body, secret);
}

export function isAuthenticPersonalId(value: unknown, secret: string): value is string {
  if (!hasPersonalIdShape(value)) return false;
  const expected = value.slice(0, BODY_LENGTH) + personalCheckChar(value.slice(0, BODY_LENGTH), secret);
  return timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}
