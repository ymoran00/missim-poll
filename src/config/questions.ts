export const questions = {
  q1: {
    resultsSlug: "n4w8hj3c",
    title: "הצבעה בקטגוריית יחידים",
    subtitle: "מועמדים:",
    resultsTitle: "תוצאות הצבעת קטגוריית יחידים",
    options: [
      { id: "ashdod", label: "אשדוד" },
      { id: "jerusalem", label: "ירושלים" },
      { id: "ta1", label: 'ת"א 1' },
    ],
  },
  q2: {
    resultsSlug: "b3y6lc8a",
    title: "הצבעה בקטגוריית חברות",
    subtitle: "מועמדים:",
    resultsTitle: "תוצאות הצבעת קטגוריית חברות",
    options: [
      { id: "ta_center", label: 'ת"א מרכז' },
      { id: "nof_hagalil", label: "נוף הגליל" },
      { id: "maam_rehovot", label: 'מע"מ רחובות' },
    ],
  },
} as const;

export type QuestionId = keyof typeof questions;

export type PublicOption = {
  id: string;
  label: string;
};

export type PublicQuestion = {
  id: QuestionId;
  title: string;
  subtitle: string;
  resultsTitle: string;
  options: PublicOption[];
};

export function questionIds(): QuestionId[] {
  return Object.keys(questions) as QuestionId[];
}

export function isQuestionId(value: string): value is QuestionId {
  return Object.prototype.hasOwnProperty.call(questions, value);
}

export function isOptionId(questionId: QuestionId, optionId: string): boolean {
  return questions[questionId].options.some((option) => option.id === optionId);
}

export function findBySlug(slug: string): QuestionId | null {
  for (const id of questionIds()) {
    if (questions[id].resultsSlug === slug) return id;
  }
  return null;
}

export function publicQuestions(): PublicQuestion[] {
  return questionIds().map((id) => {
    const question = questions[id];
    return {
      id,
      title: question.title,
      subtitle: question.subtitle,
      resultsTitle: question.resultsTitle,
      options: question.options.map((option) => ({
        id: option.id,
        label: option.label,
      })),
    };
  });
}
