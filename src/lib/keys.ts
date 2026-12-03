import type { QuestionId } from "@/config/questions";

export function voteCookieName(questionId: QuestionId) {
  return `voted_${questionId}`;
}

export function voteStorageKey(questionId: QuestionId) {
  return `voted:${questionId}`;
}
