// what the importer produces (only what the CSV contains)
export type NewChoice = {
    label: string;
    isCorrect: boolean;
};

export type NewQuestion = {
    prompt: string;
    choices: NewChoice[];
};

// what the admin chooses for the exam (sent in the URL, not in the CSV)
export type ExamSettings = {
    lessonId: number;
    title: string;
    passThreshold: number;
};

// everything needed to save an exam: the admin's settings + the questions from the CSV
export type NewExam = ExamSettings & {
    questions: NewQuestion[];
};

// what we answer once the exam is saved
export type CreatedExam = {
    examId: number;
    lessonId: number;
    version: number;
    passThreshold: number;
};

// an exam without its questions, as stored in the exams table
export type ExamSummary = {
    examId: number;
    lessonId: number;
    version: number;
    title: string;
    passThreshold: number;
};

// admin list (GET /api/exams): one line per exam version, without the questions
export type ExamListItem = ExamSummary & {
    courseId: number;
    lessonTitle: string;
    questionCount: number;
    isCurrent: boolean; // true for the highest version of its lesson
    createdAt: Date;
};

// admin view: every choice says if it is correct
export type StudentExamChoice = {
    choiceId: number;
    label: string;
};

export type ExamChoice = StudentExamChoice & {
    isCorrect: boolean;
};

export type ExamQuestion = {
    questionId: number;
    prompt: string;
    choices: ExamChoice[];
};

export type StudentExamQuestion = Omit<ExamQuestion, "choices"> & {
    choices: StudentExamChoice[];
};

export type ExamWithQuestions = ExamSummary & {
    questions: ExamQuestion[];
};

export type StudentExam = ExamSummary & {
    questions: StudentExamQuestion[];
};

// what the student sends: the choices they ticked, question by question
export type SubmittedAnswer = {
    questionId: number;
    choiceIds: number[];
};

// one attempt, as saved in exam_attempts
export type NewExamAttempt = {
    userId: number;
    examId: number;
    score: number;
    passed: boolean;
};

// what the student gets back after submitting (never the correct answers)
export type ExamResult = {
    attemptId: number;
    examId: number;
    score: number;
    maxScore: number;
    passThreshold: number;
    passed: boolean;
};

