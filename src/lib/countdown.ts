export const ROUND_SEC = 60;
export const ROUND_MS = ROUND_SEC * 1000;

// The projector counts down the server's remaining time. Comparing the absolute
// deadline with the laptop clock shows 1:03 when that clock is a few seconds behind.
export function clientDeadline(endsAt: number, serverNow: number, clientNow: number) {
  const remaining = endsAt - serverNow;
  if (!Number.isFinite(remaining) || remaining <= 0) return clientNow;
  return clientNow + remaining;
}

export function remainingSeconds(deadline: number, now: number) {
  if (!(now > 0) || deadline <= now) return 0;
  return Math.min(ROUND_SEC, Math.ceil((deadline - now) / 1000));
}

export function parseRoundStamp(data: string, clientNow: number) {
  const [endsRaw, nowRaw] = data.split("|");
  const endsAt = Number(endsRaw);
  if (!Number.isFinite(endsAt)) return null;
  const serverNow = nowRaw === undefined || nowRaw === "" ? clientNow : Number(nowRaw);
  if (!Number.isFinite(serverNow)) return null;
  return { endsAt, serverNow };
}
