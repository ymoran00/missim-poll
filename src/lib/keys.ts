import type { QuestionId } from "@/config/questions";

export function voteCookiePrefix(questionId: QuestionId) {
  return `voted_${questionId}_`;
}

export function voteCookieName(questionId: QuestionId, token: string) {
  return `${voteCookiePrefix(questionId)}${token}`;
}

export function voteStorageKey(questionId: QuestionId, token: string) {
  return `voted:${questionId}:${token}`;
}
