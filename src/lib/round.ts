import { isQuestionId, questionIds, type QuestionId } from "@/config/questions";
import { ROUND_MS } from "@/lib/countdown";
import { getRedis } from "@/lib/redis";

export { ROUND_MS };
export const ROUND_KEY = "voting:round";

export type ActiveRound = {
  questionId: QuestionId;
  endsAt: number;
};

export type RoundState = { status: "running"; endsAt: number } | { status: "ended" };

export function openedKey(questionId: QuestionId) {
  return `voting:opened:${questionId}`;
}

export function legacyViewerKeys(questionId: QuestionId) {
  return [`voting:open:${questionId}`, `voting:viewer:${questionId}`];
}

export function roundResetKeys() {
  return [
    ROUND_KEY,
    ...questionIds().flatMap((id) => [openedKey(id), ...legacyViewerKeys(id)]),
  ];
}

// First open starts the minute. A later open keeps the same end time while this
// category is still the running round, and otherwise leaves the clock alone.
const OPEN_SCRIPT = `
local opened = redis.call("GET", KEYS[1])
local round = redis.call("GET", KEYS[2])
local now = tonumber(ARGV[1])
local question = ARGV[2]
local duration = tonumber(ARGV[3])
if not opened then
  local ends = now + duration
  redis.call("SET", KEYS[1], "1")
  redis.call("SET", KEYS[2], question .. "|" .. tostring(now) .. "|" .. tostring(ends))
  return "started|" .. tostring(ends)
end
if round then
  local q, started, ends = string.match(round, "^([^|]+)|([^|]+)|([^|]+)$")
  if q == question and tonumber(ends) > now then
    return "running|" .. ends
  end
end
return "ended"
`;

const EXTEND_SCRIPT = `
local now = tonumber(ARGV[1])
local question = ARGV[2]
local duration = tonumber(ARGV[3])
local ends = now + duration
redis.call("SET", KEYS[1], "1")
redis.call("SET", KEYS[2], question .. "|" .. tostring(now) .. "|" .. tostring(ends))
return "running|" .. tostring(ends)
`;

function parseRunning(result: unknown): RoundState {
  const text = String(result ?? "");
  const match = /^(?:started|running)\|(\d+)$/.exec(text);
  if (!match) return { status: "ended" };
  return { status: "running", endsAt: Number(match[1]) };
}

export async function openRound(questionId: QuestionId, now = Date.now()): Promise<RoundState> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  const result = await redis.eval<string[], string>(
    OPEN_SCRIPT,
    [openedKey(questionId), ROUND_KEY],
    [String(now), questionId, String(ROUND_MS)],
  );
  return parseRunning(result);
}

export async function extendRound(questionId: QuestionId, now = Date.now()): Promise<RoundState> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is not configured");

  const result = await redis.eval<string[], string>(
    EXTEND_SCRIPT,
    [openedKey(questionId), ROUND_KEY],
    [String(now), questionId, String(ROUND_MS)],
  );
  return parseRunning(result);
}

export async function getRound(now = Date.now()): Promise<ActiveRound | null> {
  const redis = getRedis();
  if (!redis) return null;

  const raw = await redis.get<string>(ROUND_KEY);
  if (typeof raw !== "string") return null;
  const [questionId, , endsAtRaw] = raw.split("|");
  if (!questionId || !isQuestionId(questionId)) return null;
  const endsAt = Number(endsAtRaw);
  if (!Number.isFinite(endsAt) || endsAt <= now) return null;
  return { questionId, endsAt };
}
