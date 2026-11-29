import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";
import {
    getClassProgress,
    getMyCourseProgress,
    getMyProgress,
    getStudentProgress,
} from "../../src/progress/progress-service";
import {
    findLessonProgress,
    findStudentCourseCounts,
} from "../../src/progress/progress-repository";
import {
    findClassById,
    findClassIdByUserId,
} from "../../src/classes/class-member-repository";
import { findCourseById } from "../../src/courses/course-repository";
import {
    findCoursesByClassId,
    isCourseAssignedToClass,
} from "../../src/courses/class-course-repository";
import { findUserById } from "../../src/users/user-repository";
import {
    ClassNotAssignedError,
    ClassNotFoundError,
} from "../../src/classes/class-error";
import {
    CourseNotAssignedError,
    CourseNotFoundError,
} from "../../src/courses/course-error";
import { UsersDoesNotExistError } from "../../src/users/user-error";
import { Role } from "../../src/users/user-types";
import type { UserWithPasswordDate } from "../../src/users/user-types";
import type { Course } from "../../src/courses/course-types";
import type {
    CourseLessonProgress,
    LessonProgress,
    StudentCourseCounts,
} from "../../src/progress/progress-types";

const pool = {} as Pool;

vi.mock("../../src/progress/progress-repository", () => ({
    findLessonProgress: vi.fn(),
    findStudentCourseCounts: vi.fn(),
}));

vi.mock("../../src/classes/class-member-repository", () => ({
    findClassById: vi.fn(),
    findClassIdByUserId: vi.fn(),
}));

vi.mock("../../src/courses/course-repository", () => ({
    findCourseById: vi.fn(),
}));

vi.mock("../../src/courses/class-course-repository", () => ({
    findCoursesByClassId: vi.fn(),
    isCourseAssignedToClass: vi.fn(),
}));

vi.mock("../../src/users/user-repository", () => ({
    findUserById: vi.fn(),
}));

beforeEach(() => {
    vi.resetAllMocks();
});

const INEXISTANT_ID = 999_999_999;

// all distinct on purpose: a swapped argument would be caught
const USER_ID = 10;
const CLASS_ID = 20;
const COURSE_ID = 30;

function buildCourse(id: number): Course {
    return { id, title: `Course ${id}`, description: null };
}

function buildUser(
    id: number,
    role: Role = Role.Student,
): UserWithPasswordDate {
    return {
        id,
        lastname: "Lovelace",
        firstname: "Ada",
        email: "ada@test.local",
        role,
        passwordChangedAt: null,
    };
}

function buildCounts(
    userId: number,
    courseId: number | null,
    passed: number,
    total: number,
): StudentCourseCounts {
    return {
        userId,
        firstname: `First${userId}`,
        lastname: `Last${userId}`,
        courseId,
        courseTitle: courseId === null ? null : `Course ${courseId}`,
        passed,
        total,
    };
}

function buildLesson(
    lessonId: number,
    overrides: Partial<LessonProgress> = {},
): LessonProgress {
    return {
        lessonId,
        title: `Lesson ${lessonId}`,
        position: lessonId,
        hasExam: true,
        passed: false,
        readAt: null,
        maxScore: 10,
        attemptCount: 0,
        bestScore: null,
        latestAttempt: null,
        ...overrides,
    };
}

function buildLine(
    courseId: number,
    lesson: LessonProgress,
): CourseLessonProgress {
    return { courseId, lesson };
}

function buildPassedLesson(lessonId: number): LessonProgress {
    return buildLesson(lessonId, {
        passed: true,
        attemptCount: 1,
        bestScore: 80,
        latestAttempt: {
            score: 80,
            passed: true,
            submittedAt: new Date("2030-01-01T10:00:00Z"),
        },
    });
}

describe("getMyProgress", () => {
    it("should return an empty array without reading any progress when the student has no class", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(null);

        // Act
        const progress = await getMyProgress(pool, USER_ID);

        // Assert
        expect(progress).toEqual([]);
        expect(findStudentCourseCounts).not.toHaveBeenCalled();
    });

    it("should return passed, total and percent for each course of the class of the student", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findStudentCourseCounts).mockResolvedValue([
            buildCounts(USER_ID, 1, 6, 10),
            buildCounts(USER_ID, 2, 0, 4),
        ]);

        // Act
        const progress = await getMyProgress(pool, USER_ID);

        // Assert
        expect(findClassIdByUserId).toHaveBeenCalledWith(pool, USER_ID);
        // only this student: the user id is given to the repository
        expect(findStudentCourseCounts).toHaveBeenCalledWith(
            pool,
            CLASS_ID,
            USER_ID,
        );
        expect(progress).toEqual([
            {
                courseId: 1,
                title: "Course 1",
                passed: 6,
                total: 10,
                percent: 60,
            },
            { courseId: 2, title: "Course 2", passed: 0, total: 4, percent: 0 },
        ]);
    });

    it.each([
        { passed: 1, total: 3, percent: 33 },
        { passed: 2, total: 3, percent: 67 },
        { passed: 1, total: 8, percent: 13 }, // 12.5 rounds up
        { passed: 3, total: 3, percent: 100 },
        { passed: 0, total: 5, percent: 0 },
    ])(
        "should give $percent percent for $passed passed out of $total",
        async ({ passed, total, percent }) => {
            // Arrange
            vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
            vi.mocked(findStudentCourseCounts).mockResolvedValue([
                buildCounts(USER_ID, 1, passed, total),
            ]);

            // Act
            const progress = await getMyProgress(pool, USER_ID);

            // Assert
            expect(progress[0].percent).toBe(percent);
        },
    );

    it("should give a null percent when the course has nothing to pass yet", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findStudentCourseCounts).mockResolvedValue([
            buildCounts(USER_ID, 1, 0, 0),
        ]);

        // Act
        const progress = await getMyProgress(pool, USER_ID);

        // Assert
        expect(progress).toEqual([
            {
                courseId: 1,
                title: "Course 1",
                passed: 0,
                total: 0,
                percent: null,
            },
        ]);
    });

    it("should return an empty array when the class has no course (line without course)", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findStudentCourseCounts).mockResolvedValue([
            buildCounts(USER_ID, null, 0, 0),
        ]);

        // Act
        const progress = await getMyProgress(pool, USER_ID);

        // Assert
        expect(progress).toEqual([]);
    });

    it("should propagate repository errors", async () => {
        // Arrange
        const error = new Error("database down");
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findStudentCourseCounts).mockRejectedValue(error);

        // Act & Assert
        await expect(getMyProgress(pool, USER_ID)).rejects.toBe(error);
    });
});

describe("getMyCourseProgress", () => {
    function mockAssignedCourse(): void {
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findCourseById).mockResolvedValue(buildCourse(COURSE_ID));
        vi.mocked(isCourseAssignedToClass).mockResolvedValue(true);
    }

    it("should throw ClassNotAssignedError when the student has no class", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getMyCourseProgress(pool, USER_ID, COURSE_ID),
        ).rejects.toBeInstanceOf(ClassNotAssignedError);

        expect(findCourseById).not.toHaveBeenCalled();
        expect(findLessonProgress).not.toHaveBeenCalled();
    });

    it("should throw CourseNotFoundError when the course does not exist or is archived", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findCourseById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getMyCourseProgress(pool, USER_ID, INEXISTANT_ID),
        ).rejects.toBeInstanceOf(CourseNotFoundError);

        expect(isCourseAssignedToClass).not.toHaveBeenCalled();
        expect(findLessonProgress).not.toHaveBeenCalled();
    });

    it("should throw CourseNotAssignedError when the course is not assigned to the class of the student", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findCourseById).mockResolvedValue(buildCourse(COURSE_ID));
        vi.mocked(isCourseAssignedToClass).mockResolvedValue(false);

        // Act & Assert
        await expect(
            getMyCourseProgress(pool, USER_ID, COURSE_ID),
        ).rejects.toBeInstanceOf(CourseNotAssignedError);

        expect(isCourseAssignedToClass).toHaveBeenCalledWith(
            pool,
            CLASS_ID,
            COURSE_ID,
        );
        expect(findLessonProgress).not.toHaveBeenCalled();
    });

    it("should return the course with its lessons and counts computed from those lessons", async () => {
        // Arrange
        mockAssignedCourse();
        vi.mocked(findLessonProgress).mockResolvedValue([
            buildLine(COURSE_ID, buildPassedLesson(1)),
            buildLine(COURSE_ID, buildLesson(2)),
            buildLine(COURSE_ID, buildPassedLesson(3)),
        ]);

        // Act
        const progress = await getMyCourseProgress(pool, USER_ID, COURSE_ID);

        // Assert
        expect(findLessonProgress).toHaveBeenCalledWith(
            pool,
            USER_ID,
            CLASS_ID,
            COURSE_ID,
        );
        expect(progress).toEqual({
            courseId: COURSE_ID,
            title: `Course ${COURSE_ID}`,
            passed: 2,
            total: 3,
            percent: 67,
            lessons: [
                buildPassedLesson(1),
                buildLesson(2),
                buildPassedLesson(3),
            ],
        });
    });

    it("should not leak the course id into the lessons", async () => {
        // Arrange
        mockAssignedCourse();
        vi.mocked(findLessonProgress).mockResolvedValue([
            buildLine(COURSE_ID, buildLesson(1)),
        ]);

        // Act
        const progress = await getMyCourseProgress(pool, USER_ID, COURSE_ID);

        // Assert
        expect(progress.lessons[0]).not.toHaveProperty("courseId");
    });

    it("should count a lesson as passed even when the latest attempt failed", async () => {
        // Arrange
        mockAssignedCourse();
        vi.mocked(findLessonProgress).mockResolvedValue([
            buildLine(
                COURSE_ID,
                buildLesson(1, {
                    passed: true, // passed once, on any version
                    attemptCount: 2,
                    bestScore: 80,
                    latestAttempt: {
                        score: 30,
                        passed: false,
                        submittedAt: new Date("2030-02-01T10:00:00Z"),
                    },
                }),
            ),
        ]);

        // Act
        const progress = await getMyCourseProgress(pool, USER_ID, COURSE_ID);

        // Assert
        expect(progress.passed).toBe(1);
        expect(progress.percent).toBe(100);
    });

    it("should return 0 out of 0 with a null percent when the course has no lesson to pass", async () => {
        // Arrange
        mockAssignedCourse();
        vi.mocked(findLessonProgress).mockResolvedValue([]);

        // Act
        const progress = await getMyCourseProgress(pool, USER_ID, COURSE_ID);

        // Assert
        expect(progress).toEqual({
            courseId: COURSE_ID,
            title: `Course ${COURSE_ID}`,
            passed: 0,
            total: 0,
            percent: null,
            lessons: [],
        });
    });
});

describe("getClassProgress", () => {
    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getClassProgress(pool, INEXISTANT_ID),
        ).rejects.toBeInstanceOf(ClassNotFoundError);

        expect(findStudentCourseCounts).not.toHaveBeenCalled();
    });

    it("should return one entry per student, in the order of the repository, with their courses", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue({
            id: CLASS_ID,
            name: "Class A",
        });
        vi.mocked(findStudentCourseCounts).mockResolvedValue([
            buildCounts(1, 100, 2, 4),
            buildCounts(1, 101, 0, 0),
            buildCounts(2, 100, 4, 4),
            buildCounts(2, 101, 0, 0),
        ]);

        // Act
        const progress = await getClassProgress(pool, CLASS_ID);

        // Assert
        // every student of the class: no user id given to the repository
        expect(findStudentCourseCounts).toHaveBeenCalledWith(
            pool,
            CLASS_ID,
            null,
        );
        expect(progress).toEqual({
            classId: CLASS_ID,
            className: "Class A",
            students: [
                {
                    userId: 1,
                    firstname: "First1",
                    lastname: "Last1",
                    courses: [
                        {
                            courseId: 100,
                            title: "Course 100",
                            passed: 2,
                            total: 4,
                            percent: 50,
                        },
                        {
                            courseId: 101,
                            title: "Course 101",
                            passed: 0,
                            total: 0,
                            percent: null,
                        },
                    ],
                },
                {
                    userId: 2,
                    firstname: "First2",
                    lastname: "Last2",
                    courses: [
                        {
                            courseId: 100,
                            title: "Course 100",
                            passed: 4,
                            total: 4,
                            percent: 100,
                        },
                        {
                            courseId: 101,
                            title: "Course 101",
                            passed: 0,
                            total: 0,
                            percent: null,
                        },
                    ],
                },
            ],
        });
    });

    it("should list a student with an empty list of courses when the class has no course", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue({
            id: CLASS_ID,
            name: "Class A",
        });
        vi.mocked(findStudentCourseCounts).mockResolvedValue([
            buildCounts(1, null, 0, 0),
            buildCounts(2, null, 0, 0),
        ]);

        // Act
        const progress = await getClassProgress(pool, CLASS_ID);

        // Assert
        expect(progress.students.map((s) => [s.userId, s.courses])).toEqual([
            [1, []],
            [2, []],
        ]);
    });

    it("should return an empty list of students when the class has no student", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue({
            id: CLASS_ID,
            name: "Class A",
        });
        vi.mocked(findStudentCourseCounts).mockResolvedValue([]);

        // Act
        const progress = await getClassProgress(pool, CLASS_ID);

        // Assert
        expect(progress).toEqual({
            classId: CLASS_ID,
            className: "Class A",
            students: [],
        });
    });
});

describe("getStudentProgress", () => {
    it("should throw UsersDoesNotExistError when the user does not exist or is archived", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            getStudentProgress(pool, INEXISTANT_ID),
        ).rejects.toBeInstanceOf(UsersDoesNotExistError);

        expect(findClassIdByUserId).not.toHaveBeenCalled();
        expect(findLessonProgress).not.toHaveBeenCalled();
    });

    it("should throw UsersDoesNotExistError when the user is an admin (only a student has a progress)", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(
            buildUser(USER_ID, Role.Admin),
        );

        // Act & Assert
        await expect(getStudentProgress(pool, USER_ID)).rejects.toBeInstanceOf(
            UsersDoesNotExistError,
        );

        expect(findClassIdByUserId).not.toHaveBeenCalled();
        expect(findLessonProgress).not.toHaveBeenCalled();
    });

    it("should return a null class and no course when the student is not in a class", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(buildUser(USER_ID));
        vi.mocked(findClassIdByUserId).mockResolvedValue(null);

        // Act
        const progress = await getStudentProgress(pool, USER_ID);

        // Assert
        expect(progress).toEqual({
            userId: USER_ID,
            firstname: "Ada",
            lastname: "Lovelace",
            classId: null,
            courses: [],
        });
        expect(findCoursesByClassId).not.toHaveBeenCalled();
        expect(findLessonProgress).not.toHaveBeenCalled();
    });

    it("should return every course of the class with the lessons of that course", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(buildUser(USER_ID));
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findCoursesByClassId).mockResolvedValue([
            buildCourse(100),
            buildCourse(101),
        ]);
        vi.mocked(findLessonProgress).mockResolvedValue([
            buildLine(100, buildPassedLesson(1)),
            buildLine(100, buildLesson(2)),
            buildLine(101, buildLesson(3)),
        ]);

        // Act
        const progress = await getStudentProgress(pool, USER_ID);

        // Assert
        expect(findCoursesByClassId).toHaveBeenCalledWith(pool, CLASS_ID);
        // every course of the class: no course id given to the repository
        expect(findLessonProgress).toHaveBeenCalledWith(
            pool,
            USER_ID,
            CLASS_ID,
            null,
        );
        expect(progress).toEqual({
            userId: USER_ID,
            firstname: "Ada",
            lastname: "Lovelace",
            classId: CLASS_ID,
            courses: [
                {
                    courseId: 100,
                    title: "Course 100",
                    passed: 1,
                    total: 2,
                    percent: 50,
                    lessons: [buildPassedLesson(1), buildLesson(2)],
                },
                {
                    courseId: 101,
                    title: "Course 101",
                    passed: 0,
                    total: 1,
                    percent: 0,
                    lessons: [buildLesson(3)],
                },
            ],
        });
    });

    it("should still list a course that has no lesson to pass, with 0 out of 0", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(buildUser(USER_ID));
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findCoursesByClassId).mockResolvedValue([
            buildCourse(100),
            buildCourse(101),
        ]);
        vi.mocked(findLessonProgress).mockResolvedValue([
            buildLine(100, buildPassedLesson(1)),
        ]);

        // Act
        const progress = await getStudentProgress(pool, USER_ID);

        // Assert
        expect(progress.courses[1]).toEqual({
            courseId: 101,
            title: "Course 101",
            passed: 0,
            total: 0,
            percent: null,
            lessons: [],
        });
    });

    it("should not leak the course id into the lessons", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(buildUser(USER_ID));
        vi.mocked(findClassIdByUserId).mockResolvedValue(CLASS_ID);
        vi.mocked(findCoursesByClassId).mockResolvedValue([buildCourse(100)]);
        vi.mocked(findLessonProgress).mockResolvedValue([
            buildLine(100, buildLesson(1)),
        ]);

        // Act
        const progress = await getStudentProgress(pool, USER_ID);

        // Assert
        expect(progress.courses[0].lessons[0]).not.toHaveProperty("courseId");
    });
});
