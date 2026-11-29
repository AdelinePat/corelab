import type { AnswerProblem } from "./exam-error";
import type { ExamQuestion, SubmittedAnswer } from "./exam-types";
import type { ImportResult } from "../csv/import-result";
// the score is on the same scale as the pass threshold (0 to 1000)
export const MAX_SCORE = 1000;

// every question and choice id the student sends must belong to this exam
export function findAnswerProblems(
    questions: ExamQuestion[],
    answers: SubmittedAnswer[],
): AnswerProblem[] {
    const problems: AnswerProblem[] = [];
    const questionsById = new Map(questions.map((q) => [q.questionId, q]));
    const seenQuestions = new Set<number>();

    for (const answer of answers) {
        const question = questionsById.get(answer.questionId);
        if (question === undefined) {
            problems.push({
                questionId: answer.questionId,
                reason: "question not in this exam",
            });
            continue;
        }
        if (seenQuestions.has(answer.questionId)) {
            problems.push({
                questionId: answer.questionId,
                reason: "question answered twice",
            });
            continue;
        }
        seenQuestions.add(answer.questionId);

        const choiceIds = new Set(question.choices.map((c) => c.choiceId));
        for (const choiceId of answer.choiceIds) {
            if (!choiceIds.has(choiceId)) {
                problems.push({
                    questionId: answer.questionId,
                    choiceId,
                    reason: "choice not in this question",
                });
            }
        }
    }
    return problems;
}

// one question is worth 1 point.
// - one wrong choice ticked: 0 (otherwise ticking everything would give the point)
// - otherwise: correct choices ticked / correct choices of the question
export function scoreQuestion(
    question: ExamQuestion,
    selectedChoiceIds: number[],
): number {
    const correctIds = new Set(
        question.choices.filter((c) => c.isCorrect).map((c) => c.choiceId),
    );
    const selected = new Set(selectedChoiceIds); // ticking the same choice twice counts once

    for (const choiceId of selected) {
        if (!correctIds.has(choiceId)) return 0;
    }
    return selected.size / correctIds.size;
}

// sum of the questions, brought back to 0..1000 and rounded.
// A question the student did not answer gives 0.
export function computeScore(
    questions: ExamQuestion[],
    answers: SubmittedAnswer[],
): number {
    if (questions.length === 0) return 0;

    const selectedByQuestion = new Map(
        answers.map((a) => [a.questionId, a.choiceIds]),
    );
    let points = 0;
    for (const question of questions) {
        points += scoreQuestion(
            question,
            selectedByQuestion.get(question.questionId) ?? [],
        );
    }
    return Math.round(points * 100) / 100;
}
