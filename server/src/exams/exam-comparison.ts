import type { ExamQuestion, NewQuestion } from './exam-types';

// true when the imported questions are exactly the saved ones:
// same questions, same choices, same correct answers, in the same order.
// Title and pass threshold are not compared: the threshold has its own route.
export function hasSameQuestions(
    saved: ExamQuestion[],
    imported: NewQuestion[],
): boolean {
    if (saved.length !== imported.length) return false;

    return saved.every((savedQuestion, i) => {
        const importedQuestion = imported[i];
        if (savedQuestion.prompt !== importedQuestion.prompt) return false;
        if (savedQuestion.choices.length !== importedQuestion.choices.length) {
            return false;
        }
        return savedQuestion.choices.every((savedChoice, j) => {
            const importedChoice = importedQuestion.choices[j];
            return (
                savedChoice.label === importedChoice.label &&
                savedChoice.isCorrect === importedChoice.isCorrect
            );
        });
    });
}
