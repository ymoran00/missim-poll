import { createHmac, randomBytes } from "node:crypto";
import { getRedis } from "@/lib/redis";

const SECRET_KEY = "voter:secret";

// Fingerprint visitor ids are 20 alphanumeric characters. The wider pattern still
// rejects empty and oversized values without treating the id as a secret.
export function isVisitorId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(value);
}

/** HMAC-SHA256. The raw visitor id is never stored or sent back to the browser. */
export function hashVisitorId(visitorId: string, secret: string): string {
  return createHmac("sha256", secret).update(visitorId).digest("hex");
}

export async function getVoterSecret(): Promise<string> {
  const fromEnv = process.env.VOTER_HASH_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;

  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  const value = await redis.get<string>(SECRET_KEY);
  if (typeof value === "string" && value.length >= 16) return value;

  const created = randomBytes(32).toString("hex");
  if ((await redis.set(SECRET_KEY, created, { nx: true })) === "OK") return created;

  const winner = await redis.get<string>(SECRET_KEY);
  return typeof winner === "string" && winner.length >= 16 ? winner : created;
}
