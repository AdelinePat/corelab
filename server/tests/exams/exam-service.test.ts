import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Pool } from "mysql2/promise";
import {
    importExamFromCsv,
    changeExamPassThreshold,
    getExamForAdmin,
    getExamForStudent,
    getLatestExamForAdmin,
    getLatestExamForStudent,
    listExams,
    submitExam,
} from "../../src/exams/exam-service";
import {
    createExam,
    findExamById,
    findExams,
    updateExamPassThreshold,
    findQuestionsByExamId,
    findLatestExamByLessonId,
    hasPassedLessonExam,
    recordExamAttempt,
} from "../../src/exams/exam-repository";
import {
    findLessonById,
    findLessonAvailableToStudent,
    findPreviousLessonId,
} from "../../src/lessons/lesson-repository";
import {
    DuplicateExamError,
    ExamLessonNotFoundError,
    ExamNotFoundError,
    InvalidAnswersError,
    LessonExamNotFoundError,
    InvalidPassThresholdError,
} from "../../src/exams/exam-error";
import { ErrorCode } from "../../src/errors/error-code";

// fake versions of the functions that talk to the database
vi.mock("../../src/exams/exam-repository", () => ({
    createExam: vi.fn(),
    findExamById: vi.fn(),
    findExams: vi.fn(),
    updateExamPassThreshold: vi.fn(),
    findQuestionsByExamId: vi.fn(),
    findLatestExamByLessonId: vi.fn(),
    hasPassedLessonExam: vi.fn(),
    recordExamAttempt: vi.fn(),
}));
vi.mock("../../src/lessons/lesson-repository", () => ({
    findLessonById: vi.fn(),
    findLessonAvailableToStudent: vi.fn(),
    findPreviousLessonId: vi.fn(),
}));

describe("importExamFromCsv", () => {
    const fakePool = {} as Pool; // never really used: the repository is fake
    const SETTINGS = { lessonId: 12, title: "PHP basics", passThreshold: 1 };
    const LESSON = { id: 12, courseId: 3, title: "PHP", position: 1 };
    const CREATED_EXAM = {
        examId: 8,
        lessonId: LESSON.id,
        version: 1,
        passThreshold: 1,
    };
    const VALID_CSV =
        "question_number;question;choice;is_correct\n" +
        "1;What is PHP?;A programming language;true\n" +
        "1;What is PHP?;A database;false";

    // the questions of VALID_CSV, as findQuestionsByExamId returns them
    const SAVED_QUESTIONS = [
        {
            questionId: 1,
            prompt: "What is PHP?",
            choices: [
                {
                    choiceId: 1,
                    label: "A programming language",
                    isCorrect: true,
                },
                { choiceId: 2, label: "A database", isCorrect: false },
            ],
        },
    ];
    const LATEST_EXAM = {
        examId: 7,
        lessonId: 12,
        version: 1,
        title: "PHP basics",
        passThreshold: 1,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(null); // no exam yet by default
    });

    // ---------- the case where everything goes well ----------

    it("should save the exam and return it when the CSV is valid", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(createExam).mockResolvedValue(CREATED_EXAM);

        // Act
        const result = await importExamFromCsv(fakePool, SETTINGS, VALID_CSV);

        // Assert
        expect(result).toEqual(CREATED_EXAM);
    });

    // ---------- the cases where something is wrong ----------

    it("should throw InvalidPassThresholdError and save nothing when the threshold is above the max score", async () => {
        // Arrange: VALID_CSV has 1 question, so the max score is 1
        const settings = { ...SETTINGS, passThreshold: 2 };

        // Act & Assert
        await expect(
            importExamFromCsv(fakePool, settings, VALID_CSV),
        ).rejects.toBeInstanceOf(InvalidPassThresholdError);
        expect(findLessonById).not.toHaveBeenCalled(); // fails before any DB call
        expect(createExam).not.toHaveBeenCalled();
    });

    it("should throw ValidationFailed and save nothing when the CSV is invalid", async () => {
        // Arrange: question 1 has only one choice
        const csv =
            "question_number;question;choice;is_correct\n" +
            "1;What is PHP?;A programming language;true";

        // Act & Assert
        await expect(
            importExamFromCsv(fakePool, SETTINGS, csv),
        ).rejects.toMatchObject({
            code: ErrorCode.ValidationFailed,
            details: [
                { line: 2, message: "question 1 needs at least 2 choices" },
            ],
        });
        expect(createExam).not.toHaveBeenCalled();
    });

    it("should throw ExamLessonNotFoundError and save nothing when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            importExamFromCsv(fakePool, SETTINGS, VALID_CSV),
        ).rejects.toBeInstanceOf(ExamLessonNotFoundError);
        expect(createExam).not.toHaveBeenCalled();
    });

    // ---------- RAM-80: a file identical to the current version ----------

    it("should throw DuplicateExamError and save nothing when the file is the current version", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(LATEST_EXAM);
        vi.mocked(findQuestionsByExamId).mockResolvedValue(SAVED_QUESTIONS);

        // Act & Assert
        await expect(
            importExamFromCsv(fakePool, SETTINGS, VALID_CSV),
        ).rejects.toBeInstanceOf(DuplicateExamError);
        expect(findQuestionsByExamId).toHaveBeenCalledWith(
            fakePool,
            LATEST_EXAM.examId,
        );
        expect(createExam).not.toHaveBeenCalled();
    });

    it("should say which version is identical in the error", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(LATEST_EXAM);
        vi.mocked(findQuestionsByExamId).mockResolvedValue(SAVED_QUESTIONS);

        // Act & Assert
        await expect(
            importExamFromCsv(fakePool, SETTINGS, VALID_CSV),
        ).rejects.toMatchObject({
            code: ErrorCode.Conflict,
            details: { lessonId: 12, examId: 7, version: 1 },
        });
    });

    it("should save a new version when the file differs from the current version", async () => {
        // Arrange: the saved version has another correct answer
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(LATEST_EXAM);
        vi.mocked(findQuestionsByExamId).mockResolvedValue([
            {
                ...SAVED_QUESTIONS[0],
                choices: [
                    {
                        choiceId: 1,
                        label: "A programming language",
                        isCorrect: false,
                    },
                    { choiceId: 2, label: "A database", isCorrect: true },
                ],
            },
        ]);
        vi.mocked(createExam).mockResolvedValue({
            ...CREATED_EXAM,
            version: 2,
        });

        // Act
        const result = await importExamFromCsv(fakePool, SETTINGS, VALID_CSV);

        // Assert
        expect(createExam).toHaveBeenCalledOnce();
        expect(result.version).toBe(2);
    });

    it("should not compare anything when the lesson has no exam yet", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(createExam).mockResolvedValue(CREATED_EXAM);

        // Act
        await importExamFromCsv(fakePool, SETTINGS, VALID_CSV);

        // Assert
        expect(findQuestionsByExamId).not.toHaveBeenCalled();
        expect(createExam).toHaveBeenCalledOnce();
    });
});

describe("changeExamPassThreshold", () => {
    const fakePool = {} as Pool; // never really used: the repository is fake
    const EXAM = {
        examId: 8,
        lessonId: 12,
        version: 1,
        title: "PHP basics",
        passThreshold: 70,
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    // ---------- the case where everything goes well ----------

    it("should save the new threshold and return the updated exam", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(EXAM);

        // Act
        const result = await changeExamPassThreshold(fakePool, 8, 85);

        // Assert
        expect(updateExamPassThreshold).toHaveBeenCalledWith(fakePool, 8, 85);
        expect(result).toEqual({ ...EXAM, passThreshold: 85 });
    });

    // ---------- the case where something is wrong ----------

    it("should throw ExamNotFoundError and save nothing when the exam does not exist", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            changeExamPassThreshold(fakePool, 999, 85),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
        expect(updateExamPassThreshold).not.toHaveBeenCalled();
    });
});

// shared data for the get exam tests
const EXAM = {
    examId: 8,
    lessonId: 12,
    version: 2,
    title: "PHP basics",
    passThreshold: 70,
};
const QUESTIONS = [
    {
        questionId: 1,
        prompt: "What is PHP?",
        choices: [
            { choiceId: 1, label: "A programming language", isCorrect: true },
            { choiceId: 2, label: "A database", isCorrect: false },
        ],
    },
];

describe("getExamForAdmin", () => {
    const fakePool = {} as Pool;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should return the exam with its questions and the correct answers", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(EXAM);
        vi.mocked(findQuestionsByExamId).mockResolvedValue(QUESTIONS);

        // Act
        const result = await getExamForAdmin(fakePool, 8);

        // Assert
        expect(result).toEqual({ ...EXAM, questions: QUESTIONS });
    });

    it("should throw ExamNotFoundError when the exam does not exist", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(null);

        // Act & Assert
        await expect(getExamForAdmin(fakePool, 999)).rejects.toBeInstanceOf(
            ExamNotFoundError,
        );
    });
});

describe("getExamForStudent", () => {
    const fakePool = {} as Pool;
    const STUDENT_ID = 5;
    const LESSON = { id: 12, courseId: 3, title: "PHP", position: 2 };
    const AVAILABLE = { ...LESSON, availableFrom: null };
    const PREVIOUS_LESSON_ID = 11;
    const PREVIOUS_EXAM = {
        examId: 7,
        lessonId: PREVIOUS_LESSON_ID,
        version: 1,
        title: "Intro",
        passThreshold: 50,
    };

    // by default every check passes: each test breaks only one of them
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(findExamById).mockResolvedValue(EXAM);
        vi.mocked(findLatestExamByLessonId).mockImplementation(
            async (_db, lessonId) =>
                lessonId === EXAM.lessonId ? EXAM : PREVIOUS_EXAM,
        );
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(AVAILABLE);
        vi.mocked(findPreviousLessonId).mockResolvedValue(PREVIOUS_LESSON_ID);
        vi.mocked(hasPassedLessonExam).mockResolvedValue(true);
        vi.mocked(findQuestionsByExamId).mockResolvedValue(QUESTIONS);
    });

    // ---------- the cases where the student gets the exam ----------

    it("should return the exam without saying which choices are correct", async () => {
        // Act
        const result = await getExamForStudent(fakePool, STUDENT_ID, 8);

        // Assert
        expect(result).toEqual({
            ...EXAM,
            questions: [
                {
                    questionId: 1,
                    prompt: "What is PHP?",
                    choices: [
                        { choiceId: 1, label: "A programming language" },
                        { choiceId: 2, label: "A database" },
                    ],
                },
            ],
        });
        expect(JSON.stringify(result)).not.toContain("isCorrect");
    });

    it("should check the access with the student id and the lesson's course", async () => {
        // Act
        await getExamForStudent(fakePool, STUDENT_ID, 8);

        // Assert
        expect(findLessonAvailableToStudent).toHaveBeenCalledWith(
            fakePool,
            STUDENT_ID,
            LESSON.courseId,
            LESSON.id,
            expect.any(Date),
        );
    });

    it("should give the exam of the first lesson without checking a previous exam", async () => {
        // Arrange
        vi.mocked(findPreviousLessonId).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getExamForStudent(fakePool, STUDENT_ID, 8),
        ).resolves.toMatchObject({ examId: 8 });
        expect(hasPassedLessonExam).not.toHaveBeenCalled();
    });

    it("should give the exam when the previous lesson has no exam", async () => {
        // Arrange
        vi.mocked(findLatestExamByLessonId).mockImplementation(
            async (_db, lessonId) => (lessonId === EXAM.lessonId ? EXAM : null),
        );

        // Act & Assert
        await expect(
            getExamForStudent(fakePool, STUDENT_ID, 8),
        ).resolves.toMatchObject({ examId: 8 });
        expect(hasPassedLessonExam).not.toHaveBeenCalled();
    });

    it("should give the exam when the previous exam has a threshold of 0", async () => {
        // Arrange
        vi.mocked(findLatestExamByLessonId).mockImplementation(
            async (_db, lessonId) =>
                lessonId === EXAM.lessonId
                    ? EXAM
                    : { ...PREVIOUS_EXAM, passThreshold: 0 },
        );

        // Act & Assert
        await expect(
            getExamForStudent(fakePool, STUDENT_ID, 8),
        ).resolves.toMatchObject({ examId: 8 });
        expect(hasPassedLessonExam).not.toHaveBeenCalled();
    });

    // ---------- the cases where the student gets a 404 ----------

    it("should throw ExamNotFoundError when the exam does not exist", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getExamForStudent(fakePool, STUDENT_ID, 999),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
    });

    it("should throw ExamNotFoundError when the exam is an old version", async () => {
        // Arrange: the lesson's current exam is another one (id 9)
        vi.mocked(findLatestExamByLessonId).mockResolvedValue({
            ...EXAM,
            examId: 9,
            version: 3,
        });

        // Act & Assert
        await expect(
            getExamForStudent(fakePool, STUDENT_ID, 8),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
    });

    it("should throw ExamNotFoundError when the lesson is archived", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getExamForStudent(fakePool, STUDENT_ID, 8),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
    });

    it("should throw ExamNotFoundError when the lesson is not available to the student", async () => {
        // Arrange: wrong class, course not assigned or release date not reached
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getExamForStudent(fakePool, STUDENT_ID, 8),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
        expect(findQuestionsByExamId).not.toHaveBeenCalled();
    });

    it("should throw ExamNotFoundError when the previous exam is not passed", async () => {
        // Arrange
        vi.mocked(hasPassedLessonExam).mockResolvedValue(false);

        // Act & Assert
        await expect(
            getExamForStudent(fakePool, STUDENT_ID, 8),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
        expect(hasPassedLessonExam).toHaveBeenCalledWith(
            fakePool,
            STUDENT_ID,
            PREVIOUS_LESSON_ID,
        );
    });
});

describe("submitExam", () => {
    const fakePool = {} as Pool;
    const STUDENT_ID = 5;
    const LESSON = { id: 12, courseId: 3, title: "PHP", position: 1 };
    const SUBMIT_EXAM = { ...EXAM, passThreshold: 1, maxScore: 1 };
    // EXAM (threshold 70) and QUESTIONS (1 question, choice 1 correct, choice 2 wrong) come from above

    // by default the student has access: each test changes only one thing
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(findExamById).mockResolvedValue(SUBMIT_EXAM);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(SUBMIT_EXAM);
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue({
            ...LESSON,
            availableFrom: null,
        });
        vi.mocked(findPreviousLessonId).mockResolvedValue(null); // first lesson
        vi.mocked(findQuestionsByExamId).mockResolvedValue(QUESTIONS);
        vi.mocked(recordExamAttempt).mockResolvedValue(42);
    });

    // ---------- the cases where the attempt is saved ----------

    it("should save a passed attempt and return the result when the answers are right", async () => {
        // Act
        const result = await submitExam(fakePool, STUDENT_ID, 8, [
            { questionId: 1, choiceIds: [1] },
        ]);

        // Assert
        expect(recordExamAttempt).toHaveBeenCalledWith(
            fakePool,
            { userId: STUDENT_ID, examId: 8, score: 1, passed: true },
            [1], // the ticked choices are saved with the attempt
        );
        expect(result).toEqual({
            attemptId: 42,
            examId: 8,
            score: 1,
            maxScore: 1,
            passThreshold: 1,
            passed: true,
        });
    });

    it("should save every ticked choice of every question with the attempt", async () => {
        // Arrange: the only question has 2 choices, the student ticks both
        // Act
        await submitExam(fakePool, STUDENT_ID, 8, [
            { questionId: 1, choiceIds: [1, 2] },
        ]);

        // Assert
        expect(recordExamAttempt).toHaveBeenCalledWith(
            fakePool,
            expect.anything(),
            [1, 2],
        );
    });

    it("should save a failed attempt when the score is below the threshold", async () => {
        // Act: the wrong choice is ticked, so the only question gives 0
        const result = await submitExam(fakePool, STUDENT_ID, 8, [
            { questionId: 1, choiceIds: [2] },
        ]);

        // Assert
        expect(result).toMatchObject({ score: 0, passed: false });
        expect(recordExamAttempt).toHaveBeenCalledWith(
            fakePool,
            expect.objectContaining({ score: 0, passed: false }),
            [2],
        );
    });

    it("should pass when the score is exactly the threshold", async () => {
        // Arrange: 2 questions, threshold 1, the student gets only the first
        const twoQuestions = [
            QUESTIONS[0],
            {
                questionId: 2,
                prompt: "What is SQL?",
                choices: [
                    { choiceId: 3, label: "A query language", isCorrect: true },
                    { choiceId: 4, label: "An OS", isCorrect: false },
                ],
            },
        ];
        const exam = { ...SUBMIT_EXAM, passThreshold: 1, maxScore: 2 };
        vi.mocked(findExamById).mockResolvedValue(exam);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(exam);
        vi.mocked(findQuestionsByExamId).mockResolvedValue(twoQuestions);

        // Act
        const result = await submitExam(fakePool, STUDENT_ID, 8, [
            { questionId: 1, choiceIds: [1] },
        ]);

        // Assert
        expect(result).toMatchObject({ score: 1, maxScore: 2, passed: true });
    });

    it("should never send the correct answers back", async () => {
        // Act
        const result = await submitExam(fakePool, STUDENT_ID, 8, [
            { questionId: 1, choiceIds: [2] },
        ]);

        // Assert
        expect(JSON.stringify(result)).not.toContain("isCorrect");
        expect(JSON.stringify(result)).not.toContain("choices");
    });

    // ---------- the cases where nothing is saved ----------

    it("should throw ExamNotFoundError and save nothing when the student has no access", async () => {
        // Arrange: same rule as getExamForStudent
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(null);

        // Act & Assert
        await expect(
            submitExam(fakePool, STUDENT_ID, 8, [
                { questionId: 1, choiceIds: [1] },
            ]),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
        expect(recordExamAttempt).not.toHaveBeenCalled();
    });

    it("should throw ExamNotFoundError and save nothing when the exam is an old version", async () => {
        // Arrange
        vi.mocked(findLatestExamByLessonId).mockResolvedValue({
            ...EXAM,
            examId: 9,
            version: 3,
        });

        // Act & Assert
        await expect(
            submitExam(fakePool, STUDENT_ID, 8, [
                { questionId: 1, choiceIds: [1] },
            ]),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
        expect(recordExamAttempt).not.toHaveBeenCalled();
    });

    it("should throw InvalidAnswersError and save nothing when a choice is not in the exam", async () => {
        // Act & Assert
        await expect(
            submitExam(fakePool, STUDENT_ID, 8, [
                { questionId: 1, choiceIds: [999] },
            ]),
        ).rejects.toBeInstanceOf(InvalidAnswersError);
        expect(recordExamAttempt).not.toHaveBeenCalled();
    });
});

describe("getLatestExamForAdmin", () => {
    const fakePool = {} as Pool;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should return the current exam of the lesson with the correct answers", async () => {
        // Arrange
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(EXAM);
        vi.mocked(findExamById).mockResolvedValue(EXAM);
        vi.mocked(findQuestionsByExamId).mockResolvedValue(QUESTIONS);

        // Act
        const result = await getLatestExamForAdmin(fakePool, EXAM.lessonId);

        // Assert
        expect(findLatestExamByLessonId).toHaveBeenCalledWith(
            fakePool,
            EXAM.lessonId,
        );
        expect(result).toEqual({ ...EXAM, questions: QUESTIONS });
    });

    it("should throw LessonExamNotFoundError when the lesson has no exam", async () => {
        // Arrange
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getLatestExamForAdmin(fakePool, 12),
        ).rejects.toBeInstanceOf(LessonExamNotFoundError);
        expect(findQuestionsByExamId).not.toHaveBeenCalled();
    });
});

describe("getLatestExamForStudent", () => {
    const fakePool = {} as Pool;
    const STUDENT_ID = 5;
    const LESSON = { id: 12, courseId: 3, title: "PHP", position: 1 };

    // by default the student has access: each test changes only one thing
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(EXAM);
        vi.mocked(findExamById).mockResolvedValue(EXAM);
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue({
            ...LESSON,
            availableFrom: null,
        });
        vi.mocked(findPreviousLessonId).mockResolvedValue(null); // first lesson
        vi.mocked(findQuestionsByExamId).mockResolvedValue(QUESTIONS);
    });

    it("should return the current exam of the lesson without the correct answers", async () => {
        // Act
        const result = await getLatestExamForStudent(
            fakePool,
            STUDENT_ID,
            EXAM.lessonId,
        );

        // Assert
        expect(result.examId).toBe(EXAM.examId);
        expect(JSON.stringify(result)).not.toContain("isCorrect");
    });

    it("should check the access with the student id", async () => {
        // Act
        await getLatestExamForStudent(fakePool, STUDENT_ID, EXAM.lessonId);

        // Assert
        expect(findLessonAvailableToStudent).toHaveBeenCalledWith(
            fakePool,
            STUDENT_ID,
            LESSON.courseId,
            LESSON.id,
            expect.any(Date),
        );
    });

    it("should throw LessonExamNotFoundError when the lesson has no exam", async () => {
        // Arrange
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getLatestExamForStudent(fakePool, STUDENT_ID, 12),
        ).rejects.toBeInstanceOf(LessonExamNotFoundError);
    });

    it("should throw LessonExamNotFoundError without the exam id when the student has no access", async () => {
        // Arrange: wrong class, course not assigned or release date not reached
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(null);

        // Act
        const error = await getLatestExamForStudent(
            fakePool,
            STUDENT_ID,
            EXAM.lessonId,
        ).catch((e: unknown) => e);

        // Assert: same error as "no exam", and the exam id is not revealed
        expect(error).toBeInstanceOf(LessonExamNotFoundError);
        expect((error as Error).message).not.toContain(String(EXAM.examId));
        expect(findQuestionsByExamId).not.toHaveBeenCalled();
    });
});

describe("listExams", () => {
    const fakePool = {} as Pool;
    const LESSON = { id: 12, courseId: 3, title: "PHP", position: 1 };
    const LIST = [
        {
            examId: 9,
            lessonId: 12,
            version: 2,
            title: "PHP basics",
            passThreshold: 700,
            courseId: 3,
            lessonTitle: "PHP",
            questionCount: 10,
            isCurrent: true,
            createdAt: new Date("2026-11-20T10:00:00.000Z"),
        },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should return every exam without checking a lesson when no lessonId is given", async () => {
        // Arrange
        vi.mocked(findExams).mockResolvedValue(LIST);

        // Act
        const result = await listExams(fakePool, null);

        // Assert
        expect(findExams).toHaveBeenCalledWith(fakePool, null);
        expect(findLessonById).not.toHaveBeenCalled();
        expect(result).toEqual(LIST);
    });

    it("should return the exams of the lesson when it exists", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(findExams).mockResolvedValue(LIST);

        // Act
        const result = await listExams(fakePool, 12);

        // Assert
        expect(findExams).toHaveBeenCalledWith(fakePool, 12);
        expect(result).toEqual(LIST);
    });

    it("should return an empty list when the lesson exists but has no exam", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(findExams).mockResolvedValue([]);

        // Act & Assert
        await expect(listExams(fakePool, 12)).resolves.toEqual([]);
    });

    it("should throw ExamLessonNotFoundError when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(listExams(fakePool, 999)).rejects.toBeInstanceOf(
            ExamLessonNotFoundError,
        );
        expect(findExams).not.toHaveBeenCalled();
    });
});
