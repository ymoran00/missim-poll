import type { QuestionId } from "@/config/questions";

export function voteStorageKey(questionId: QuestionId, token: string) {
  return `voted:${questionId}:${token}`;
}
