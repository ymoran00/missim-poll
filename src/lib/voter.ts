import { createHmac, randomBytes } from "node:crypto";
import { getRedis } from "@/lib/redis";

const SECRET_KEY = "voter:secret";

/** HMAC-SHA256. The raw personal id is never stored or sent back to the browser. */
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
