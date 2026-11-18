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

// admin view: every choice says if it is correct
export type ExamChoice = {
    choiceId: number;
    label: string;
    isCorrect: boolean;
};

export type ExamQuestion = {
    questionId: number;
    prompt: string;
    choices: ExamChoice[];
};

export type ExamWithQuestions = ExamSummary & {
    questions: ExamQuestion[];
};

// student view: same thing, but the answers are hidden
export type StudentExamChoice = Omit<ExamChoice, 'isCorrect'>;

export type StudentExamQuestion = Omit<ExamQuestion, 'choices'> & {
    choices: StudentExamChoice[];
};

export type StudentExam = ExamSummary & {
    questions: StudentExamQuestion[];
};
