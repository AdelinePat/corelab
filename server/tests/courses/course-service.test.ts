import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";

import {
    assignCoursesToClass,
    getCourseById,
    getCoursesByIds,
    listAllActiveCourses,
    listCoursesByClassId,
    adminListCourseLessons,
    removeCoursesFromClass,
    createCourse,
    listStudentCourses,
    studentListCourseLessons,
    setLessonRelease,
    listCourseLessons,
} from "../../src/courses/course-service";

import {
    findAllActiveCourses,
    findCourseById,
    findActiveCoursesByIds,
    findAllCoursesByIds,
    saveNewCourse,
} from "../../src/courses/course-repository";

import {
    assignCoursesToClassInDb,
    removeCoursesFromClassInDb,
    findCoursesByClassId,
    findAllCourseWithLessonsByCourseIdAndClassId,
    isCourseAssignedToClass,
    upsertLessonRelease,
    deleteLessonRelease,
} from "../../src/courses/class-course-repository";

import {
    findLessonById,
    listLessonSummariesByCourse,
} from "../../src/lessons/lesson-repository";
import { LessonNotFoundError } from "../../src/lessons/lesson-error";

import {
    findClassById,
    findClassIdByUserId,
} from "../../src/classes/class-member-repository";

import {
    CourseNotFoundError,
    CoursesNotFoundError,
    CourseNotAssignedError,
    CourseProblemCode,
    InvalidCourseError,
    AlreadyExistsCourseError,
} from "../../src/courses/course-error";

import {
    ClassNotAssignedError,
    ClassNotFoundError,
} from "../../src/classes/class-error";

import type {
    Course,
    CourseWithActiveFlag,
    CourseWithLessons,
    NewCourse,
} from "../../src/courses/course-types";

import type { Lesson, LessonMetadata } from "../../src/lessons/lesson-types";

import { randomUUID } from "crypto";

const pool = {} as Pool;

vi.mock("../../src/courses/course-repository", () => ({
    findAllActiveCourses: vi.fn(),
    findCourseById: vi.fn(),
    findActiveCoursesByIds: vi.fn(),
    findAllCoursesByIds: vi.fn(),
    saveNewCourse: vi.fn(),
}));

vi.mock("../../src/courses/class-course-repository", () => ({
    assignCoursesToClassInDb: vi.fn(),
    removeCoursesFromClassInDb: vi.fn(),
    findCoursesByClassId: vi.fn(),
    findAllCourseWithLessonsByCourseIdAndClassId: vi.fn(),
    isCourseAssignedToClass: vi.fn(),
    upsertLessonRelease: vi.fn(),
    deleteLessonRelease: vi.fn(),
}));

vi.mock("../../src/lessons/lesson-repository", () => ({
    findLessonById: vi.fn(),
    listLessonSummariesByCourse: vi.fn(),
}));

vi.mock("../../src/classes/class-member-repository", () => ({
    findClassById: vi.fn(),
    findClassIdByUserId: vi.fn(),
}));

beforeEach(() => {
    vi.resetAllMocks();
});

const INEXISTANT_ID = 999_999_999;

function buildNewCourse(): NewCourse {
    return {
        title: `Course ${randomUUID()}`,
        description: "Some course description",
    };
}

function buildCourse(id: number): Course {
    return {
        id,
        title: `Course ${id}`,
        description: "Some course description",
    };
}

function buildCourseWithActiveFlag(
    id: number,
    isActive = true,
): CourseWithActiveFlag {
    return {
        ...buildCourse(id),
        isActive,
    };
}

function buildLessonMetadata(id: number, courseId: number): LessonMetadata {
    return {
        id,
        courseId,
        title: `Lesson ${id}`,
        position: id,
        availableFrom: null,
    };
}

function buildPlaceholderLessonRow(): LessonMetadata {
    // LEFT JOIN row when the course is assigned but has no lessons
    return {
        id: null,
        courseId: null,
        title: null,
        position: null,
        availableFrom: null,
    } as unknown as LessonMetadata;
}

function mockExistingClass(): void {
    vi.mocked(findClassById).mockResolvedValue(
        {} as NonNullable<Awaited<ReturnType<typeof findClassById>>>,
    );
}

describe("listAllActiveCourses", () => {
    it("should return all active courses", async () => {
        // Arrange
        const courses = [buildCourse(1), buildCourse(2)];
        vi.mocked(findAllActiveCourses).mockResolvedValue(courses);

        // Act
        const result = await listAllActiveCourses(pool);

        // Assert
        expect(result).toEqual(courses);
        expect(findAllActiveCourses).toHaveBeenCalledOnce();
        expect(findAllActiveCourses).toHaveBeenCalledWith(pool);
    });

    it("should return an empty array when no active courses exist", async () => {
        // Arrange
        vi.mocked(findAllActiveCourses).mockResolvedValue([]);

        // Act
        const result = await listAllActiveCourses(pool);

        // Assert
        expect(result).toEqual([]);
    });
});

describe("getCourseById", () => {
    it("should return the course when it exists", async () => {
        // Arrange
        const course = buildCourse(1);
        vi.mocked(findCourseById).mockResolvedValue(course);

        // Act
        const result = await getCourseById(pool, course.id);

        // Assert
        expect(result).toEqual(course);
        expect(findCourseById).toHaveBeenCalledOnce();
        expect(findCourseById).toHaveBeenCalledWith(pool, course.id);
    });

    it("should throw CourseNotFoundError when the course does not exist", async () => {
        // Arrange
        vi.mocked(findCourseById).mockResolvedValue(null);

        // Act & Assert
        await expect(getCourseById(pool, INEXISTANT_ID)).rejects.toBeInstanceOf(
            CourseNotFoundError,
        );
    });
});

describe("getCoursesByIds", () => {
    it("should return an empty array when no course ids are provided", async () => {
        // Act
        const result = await getCoursesByIds(pool, []);

        // Assert
        expect(result).toEqual([]);
        expect(findAllActiveCourses).not.toHaveBeenCalled();
        expect(findActiveCoursesByIds).not.toHaveBeenCalled();
    });

    it("should return the requested courses", async () => {
        // Arrange
        const course1 = buildCourse(1);
        const course2 = buildCourse(2);

        vi.mocked(findAllActiveCourses).mockResolvedValue([course1, course2]);
        vi.mocked(findActiveCoursesByIds).mockResolvedValue([course1, course2]);

        // Act
        const result = await getCoursesByIds(pool, [course1.id, course2.id]);

        // Assert
        expect(result).toEqual([course1, course2]);
        expect(findAllActiveCourses).toHaveBeenCalledOnce();
        expect(findActiveCoursesByIds).toHaveBeenCalledOnce();
        expect(findActiveCoursesByIds).toHaveBeenCalledWith(
            pool,
            new Set([course1.id, course2.id]),
        );
    });

    it("should remove duplicate ids before querying", async () => {
        // Arrange
        const course = buildCourse(1);

        vi.mocked(findAllActiveCourses).mockResolvedValue([course]);
        vi.mocked(findActiveCoursesByIds).mockResolvedValue([course]);

        // Act
        const result = await getCoursesByIds(pool, [course.id, course.id]);

        // Assert
        expect(result).toEqual([course]);
        expect(findActiveCoursesByIds).toHaveBeenCalledWith(
            pool,
            new Set([course.id]),
        );
    });

    it("should throw CoursesNotFoundError when one or more courses do not exist", async () => {
        // Arrange
        const course = buildCourse(1);

        vi.mocked(findAllActiveCourses).mockResolvedValue([course]);

        // Act & Assert
        await expect(
            getCoursesByIds(pool, [course.id, INEXISTANT_ID]),
        ).rejects.toBeInstanceOf(CoursesNotFoundError);

        expect(findActiveCoursesByIds).not.toHaveBeenCalled();
    });
});

describe("assignCoursesToClass", () => {
    it("should do nothing when no course ids are provided", async () => {
        // Act
        await assignCoursesToClass(pool, 1, []);

        // Assert
        expect(findClassById).not.toHaveBeenCalled();
        expect(findAllCoursesByIds).not.toHaveBeenCalled();
        expect(assignCoursesToClassInDb).not.toHaveBeenCalled();
    });

    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            assignCoursesToClass(pool, INEXISTANT_ID, [1]),
        ).rejects.toBeInstanceOf(ClassNotFoundError);

        expect(findAllCoursesByIds).not.toHaveBeenCalled();
        expect(assignCoursesToClassInDb).not.toHaveBeenCalled();
    });

    it("should assign the courses when the class and all courses are valid", async () => {
        // Arrange
        mockExistingClass();

        const course1 = buildCourseWithActiveFlag(1);
        const course2 = buildCourseWithActiveFlag(2);

        vi.mocked(findAllCoursesByIds).mockResolvedValue([course1, course2]);

        // Act
        await assignCoursesToClass(pool, 10, [course1.id, course2.id]);

        // Assert
        expect(findClassById).toHaveBeenCalledWith(pool, 10);
        expect(findAllCoursesByIds).toHaveBeenCalledWith(
            pool,
            new Set([course1.id, course2.id]),
        );
        expect(assignCoursesToClassInDb).toHaveBeenCalledOnce();
        expect(assignCoursesToClassInDb).toHaveBeenCalledWith(
            pool,
            10,
            new Set([course1.id, course2.id]),
        );
    });

    it("should remove duplicate course ids before assigning", async () => {
        // Arrange
        mockExistingClass();

        const course = buildCourseWithActiveFlag(1);
        vi.mocked(findAllCoursesByIds).mockResolvedValue([course]);

        // Act
        await assignCoursesToClass(pool, 10, [course.id, course.id]);

        // Assert
        expect(findAllCoursesByIds).toHaveBeenCalledWith(
            pool,
            new Set([course.id]),
        );
        expect(assignCoursesToClassInDb).toHaveBeenCalledWith(
            pool,
            10,
            new Set([course.id]),
        );
    });

    it("should throw InvalidCourseError when a requested course does not exist", async () => {
        // Arrange
        mockExistingClass();
        vi.mocked(findAllCoursesByIds).mockResolvedValue([]);

        // Act & Assert
        await expect(
            assignCoursesToClass(pool, 10, [INEXISTANT_ID]),
        ).rejects.toBeInstanceOf(InvalidCourseError);

        expect(assignCoursesToClassInDb).not.toHaveBeenCalled();
    });

    it("should throw InvalidCourseError when a requested course is archived", async () => {
        // Arrange
        mockExistingClass();

        const archivedCourse = buildCourseWithActiveFlag(1, false);
        vi.mocked(findAllCoursesByIds).mockResolvedValue([archivedCourse]);

        // Act & Assert
        await expect(
            assignCoursesToClass(pool, 10, [archivedCourse.id]),
        ).rejects.toBeInstanceOf(InvalidCourseError);

        expect(assignCoursesToClassInDb).not.toHaveBeenCalled();
    });

    it("should collect all problems when multiple requested courses are invalid", async () => {
        // Arrange
        mockExistingClass();

        const archivedCourse = buildCourseWithActiveFlag(1, false);
        const activeCourse = buildCourseWithActiveFlag(2);

        vi.mocked(findAllCoursesByIds).mockResolvedValue([
            archivedCourse,
            activeCourse,
        ]);

        const requestedIds = [
            archivedCourse.id,
            activeCourse.id,
            INEXISTANT_ID,
        ];

        // Act & Assert
        await expect(
            assignCoursesToClass(pool, 10, requestedIds),
        ).rejects.toMatchObject({
            details: {
                problems: [
                    {
                        courseId: archivedCourse.id,
                        reason: CourseProblemCode.Archived,
                    },
                    {
                        courseId: INEXISTANT_ID,
                        reason: CourseProblemCode.NotFound,
                    },
                ],
            },
        });

        expect(assignCoursesToClassInDb).not.toHaveBeenCalled();
    });
});

describe("removeCoursesFromClass", () => {
    it("should do nothing when no course ids are provided", async () => {
        // Act
        await removeCoursesFromClass(pool, 10, []);

        // Assert
        expect(findClassById).not.toHaveBeenCalled();
        expect(removeCoursesFromClassInDb).not.toHaveBeenCalled();
    });

    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            removeCoursesFromClass(pool, INEXISTANT_ID, [1]),
        ).rejects.toBeInstanceOf(ClassNotFoundError);

        expect(removeCoursesFromClassInDb).not.toHaveBeenCalled();
    });

    it("should remove the requested courses from the class", async () => {
        // Arrange
        mockExistingClass();

        // Act
        await removeCoursesFromClass(pool, 10, [1, 2]);

        // Assert
        expect(removeCoursesFromClassInDb).toHaveBeenCalledOnce();
        expect(removeCoursesFromClassInDb).toHaveBeenCalledWith(
            pool,
            10,
            new Set([1, 2]),
        );
    });

    it("should remove duplicate ids before calling the repository", async () => {
        // Arrange
        mockExistingClass();

        // Act
        await removeCoursesFromClass(pool, 10, [1, 1, 2]);

        // Assert
        expect(removeCoursesFromClassInDb).toHaveBeenCalledWith(
            pool,
            10,
            new Set([1, 2]),
        );
    });
});

describe("listCoursesByClassId", () => {
    it("should return the courses assigned to the class", async () => {
        // Arrange
        mockExistingClass();

        const courses = [buildCourse(1), buildCourse(2)];
        vi.mocked(findCoursesByClassId).mockResolvedValue(courses);

        // Act
        const result = await listCoursesByClassId(pool, 10);

        // Assert
        expect(result).toEqual(courses);
        expect(findClassById).toHaveBeenCalledWith(pool, 10);
        expect(findCoursesByClassId).toHaveBeenCalledOnce();
        expect(findCoursesByClassId).toHaveBeenCalledWith(pool, 10);
    });

    it("should return an empty array when the class has no assigned courses", async () => {
        // Arrange
        mockExistingClass();
        vi.mocked(findCoursesByClassId).mockResolvedValue([]);

        // Act
        const result = await listCoursesByClassId(pool, 10);

        // Assert
        expect(result).toEqual([]);
    });

    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            listCoursesByClassId(pool, INEXISTANT_ID),
        ).rejects.toBeInstanceOf(ClassNotFoundError);

        expect(findCoursesByClassId).not.toHaveBeenCalled();
    });
});

describe("createCourse", () => {
    it("should create and return the course with its generated id", async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const generatedId = 42;

        vi.mocked(saveNewCourse).mockResolvedValue(generatedId);

        // Act
        const result = await createCourse(pool, newCourse);

        // Assert
        expect(result).toEqual({
            id: generatedId,
            ...newCourse,
        });
        expect(saveNewCourse).toHaveBeenCalledOnce();
        expect(saveNewCourse).toHaveBeenCalledWith(pool, newCourse);
    });

    it("should create a course with a null description", async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const generatedId = 43;

        vi.mocked(saveNewCourse).mockResolvedValue(generatedId);

        // Act
        const result = await createCourse(pool, newCourse);

        // Assert
        expect(result).toEqual({
            id: generatedId,
            ...newCourse,
        });
        expect(saveNewCourse).toHaveBeenCalledWith(pool, newCourse);
    });

    it("should propagate repository errors", async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const error = new Error("Database error");

        vi.mocked(saveNewCourse).mockRejectedValue(error);

        // Act & Assert
        await expect(createCourse(pool, newCourse)).rejects.toThrow(error);
    });

    it("should propagate AlreadyExistsCourseError raised by the repository", async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const error = new AlreadyExistsCourseError(newCourse.title);
        vi.mocked(saveNewCourse).mockRejectedValue(error);

        // Act & Assert
        await expect(createCourse(pool, newCourse)).rejects.toBe(error);
    });
});

describe("listStudentCourses", () => {
    it("should return an empty array when the student has no class", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(null);

        // Act
        const result = await listStudentCourses(pool, 5);

        // Assert
        expect(result).toEqual([]);
        expect(findCoursesByClassId).not.toHaveBeenCalled();
    });

    it("should return the courses assigned to the student's class", async () => {
        // Arrange
        const classId = 10;
        const courses = [buildCourse(1)];

        vi.mocked(findClassIdByUserId).mockResolvedValue(classId);
        vi.mocked(findCoursesByClassId).mockResolvedValue(courses);

        // Act
        const result = await listStudentCourses(pool, 5);

        // Assert
        expect(result).toEqual(courses);
        expect(findCoursesByClassId).toHaveBeenCalledWith(pool, classId);
    });
});

describe("adminListCourseLessons", () => {
    const classId = 10;

    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            adminListCourseLessons(pool, 1, INEXISTANT_ID),
        ).rejects.toBeInstanceOf(ClassNotFoundError);

        expect(findCourseById).not.toHaveBeenCalled();
        expect(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).not.toHaveBeenCalled();
    });

    it("should throw CourseNotFoundError when the course does not exist", async () => {
        // Arrange
        mockExistingClass();
        vi.mocked(findCourseById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            adminListCourseLessons(pool, INEXISTANT_ID, classId),
        ).rejects.toBeInstanceOf(CourseNotFoundError);

        expect(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).not.toHaveBeenCalled();
    });

    it("should throw CourseNotAssignedError when the course is not assigned to the class", async () => {
        // Arrange
        mockExistingClass();
        vi.mocked(findCourseById).mockResolvedValue(buildCourse(1));
        vi.mocked(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).mockResolvedValue(null);

        // Act & Assert
        await expect(
            adminListCourseLessons(pool, 1, classId),
        ).rejects.toBeInstanceOf(CourseNotAssignedError);
    });

    it("should return an empty array when the course is assigned but has no lessons", async () => {
        // Arrange
        mockExistingClass();
        vi.mocked(findCourseById).mockResolvedValue(buildCourse(1));
        vi.mocked(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).mockResolvedValue([buildPlaceholderLessonRow()]);

        // Act
        const result = await adminListCourseLessons(pool, 1, classId);

        // Assert
        expect(result).toEqual([]);
    });

    it("should return the lessons of the course for the class", async () => {
        // Arrange
        const course = buildCourse(1);
        const lessons = [
            buildLessonMetadata(1, course.id),
            buildLessonMetadata(2, course.id),
        ];
        mockExistingClass();
        vi.mocked(findCourseById).mockResolvedValue(course);
        vi.mocked(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).mockResolvedValue(lessons);

        // Act
        const result = await adminListCourseLessons(pool, course.id, classId);

        // Assert
        expect(result).toEqual(lessons);
        expect(findClassById).toHaveBeenCalledWith(pool, classId);
        expect(findCourseById).toHaveBeenCalledWith(pool, course.id);
        expect(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).toHaveBeenCalledWith(pool, course.id, classId);
    });
});

describe("studentListCourseLessons", () => {
    const userId = 5;
    const classId = 10;

    it("should throw ClassNotAssignedError when the student has no class", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(null);

        // Act & Assert
        await expect(
            studentListCourseLessons(pool, userId, 1),
        ).rejects.toBeInstanceOf(ClassNotAssignedError);

        expect(findCourseById).not.toHaveBeenCalled();
        expect(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).not.toHaveBeenCalled();
    });

    it("should throw CourseNotFoundError when the course does not exist", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(classId);
        vi.mocked(findCourseById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            studentListCourseLessons(pool, userId, INEXISTANT_ID),
        ).rejects.toBeInstanceOf(CourseNotFoundError);

        expect(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).not.toHaveBeenCalled();
    });

    it("should throw CourseNotAssignedError when the course is not assigned to the student's class", async () => {
        // Arrange
        vi.mocked(findClassIdByUserId).mockResolvedValue(classId);
        vi.mocked(findCourseById).mockResolvedValue(buildCourse(1));
        vi.mocked(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).mockResolvedValue(null);

        // Act & Assert
        await expect(
            studentListCourseLessons(pool, userId, 1),
        ).rejects.toBeInstanceOf(CourseNotAssignedError);
    });

    it("should return the course with an empty lessons array when it has no lessons", async () => {
        // Arrange
        const course = buildCourse(1);
        vi.mocked(findClassIdByUserId).mockResolvedValue(classId);
        vi.mocked(findCourseById).mockResolvedValue(course);
        vi.mocked(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).mockResolvedValue([buildPlaceholderLessonRow()]);

        // Act
        const result = await studentListCourseLessons(pool, userId, course.id);

        // Assert
        expect(result).toEqual({ ...course, lessons: [] });
    });

    it("should return the course with its lessons", async () => {
        // Arrange
        const course = buildCourse(1);
        const lessons = [
            buildLessonMetadata(1, course.id),
            buildLessonMetadata(2, course.id),
        ];
        vi.mocked(findClassIdByUserId).mockResolvedValue(classId);
        vi.mocked(findCourseById).mockResolvedValue(course);
        vi.mocked(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).mockResolvedValue(lessons);

        // Act
        const result = await studentListCourseLessons(pool, userId, course.id);

        // Assert
        const expected: CourseWithLessons = { ...course, lessons };
        expect(result).toEqual(expected);
        expect(findClassIdByUserId).toHaveBeenCalledWith(pool, userId);
        expect(
            findAllCourseWithLessonsByCourseIdAndClassId,
        ).toHaveBeenCalledWith(pool, course.id, classId);
    });
});

describe("setLessonRelease", () => {
    // all distinct on purpose: a swapped argument would be caught
    const classId = 10;
    const lessonId = 20;
    const courseId = 30;
    const releaseDate = new Date("2030-01-15T09:30:00Z");

    function buildLesson(): Lesson {
        return { id: lessonId, courseId, title: "Some lesson", position: 1 };
    }

    function mockAssignableLesson(): void {
        mockExistingClass();
        vi.mocked(findLessonById).mockResolvedValue(buildLesson());
        vi.mocked(isCourseAssignedToClass).mockResolvedValue(true);
    }

    function expectNothingWritten(): void {
        expect(upsertLessonRelease).not.toHaveBeenCalled();
        expect(deleteLessonRelease).not.toHaveBeenCalled();
    }

    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            setLessonRelease(pool, INEXISTANT_ID, lessonId, releaseDate),
        ).rejects.toBeInstanceOf(ClassNotFoundError);

        expect(findLessonById).not.toHaveBeenCalled();
        expectNothingWritten();
    });

    it("should throw LessonNotFoundError when the lesson does not exist or is archived", async () => {
        // Arrange
        mockExistingClass();
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            setLessonRelease(pool, classId, INEXISTANT_ID, releaseDate),
        ).rejects.toBeInstanceOf(LessonNotFoundError);

        expect(isCourseAssignedToClass).not.toHaveBeenCalled();
        expectNothingWritten();
    });

    it("should throw CourseNotAssignedError when the lesson's course is not assigned to the class", async () => {
        // Arrange
        mockExistingClass();
        vi.mocked(findLessonById).mockResolvedValue(buildLesson());
        vi.mocked(isCourseAssignedToClass).mockResolvedValue(false);

        // Act & Assert
        await expect(
            setLessonRelease(pool, classId, lessonId, releaseDate),
        ).rejects.toBeInstanceOf(CourseNotAssignedError);

        // it is the course of the lesson that is checked, not the lesson id
        expect(isCourseAssignedToClass).toHaveBeenCalledWith(
            pool,
            classId,
            courseId,
        );
        expectNothingWritten();
    });

    it("should save the release date and return it when a date is given", async () => {
        // Arrange
        mockAssignableLesson();

        // Act
        const result = await setLessonRelease(
            pool,
            classId,
            lessonId,
            releaseDate,
        );

        // Assert
        expect(upsertLessonRelease).toHaveBeenCalledWith(
            pool,
            classId,
            lessonId,
            releaseDate,
        );
        expect(deleteLessonRelease).not.toHaveBeenCalled();
        expect(result).toEqual({
            classId,
            lessonId,
            availableFrom: releaseDate,
        });
    });

    it("should accept a date in the past (the lesson is then simply available)", async () => {
        // Arrange
        const pastDate = new Date("2000-01-01T00:00:00Z");
        mockAssignableLesson();

        // Act
        const result = await setLessonRelease(
            pool,
            classId,
            lessonId,
            pastDate,
        );

        // Assert
        expect(upsertLessonRelease).toHaveBeenCalledWith(
            pool,
            classId,
            lessonId,
            pastDate,
        );
        expect(result.availableFrom).toEqual(pastDate);
    });

    it("should remove the release and return a null date when the date is null", async () => {
        // Arrange
        mockAssignableLesson();

        // Act
        const result = await setLessonRelease(pool, classId, lessonId, null);

        // Assert
        expect(deleteLessonRelease).toHaveBeenCalledWith(
            pool,
            classId,
            lessonId,
        );
        expect(upsertLessonRelease).not.toHaveBeenCalled();
        expect(result).toEqual({ classId, lessonId, availableFrom: null });
    });

    it("should propagate repository errors", async () => {
        // Arrange
        const error = new Error("database down");
        mockAssignableLesson();
        vi.mocked(upsertLessonRelease).mockRejectedValue(error);

        // Act & Assert
        await expect(
            setLessonRelease(pool, classId, lessonId, releaseDate),
        ).rejects.toBe(error);
    });
});

describe("listCourseLessons", () => {
    it("should return the lessons of the course when the course exists", async () => {
        // Arrange
        const lessons: Lesson[] = [
            { id: 1, courseId: 3, title: "First", position: 1 },
            { id: 2, courseId: 3, title: "Second", position: 2 },
        ];
        vi.mocked(findCourseById).mockResolvedValue(buildCourse(3));
        vi.mocked(listLessonSummariesByCourse).mockResolvedValue(lessons);

        // Act
        const result = await listCourseLessons(pool, 3);

        // Assert
        expect(listLessonSummariesByCourse).toHaveBeenCalledWith(pool, 3);
        expect(result).toEqual(lessons);
    });

    it("should return an empty list for a course without lessons", async () => {
        // Arrange
        vi.mocked(findCourseById).mockResolvedValue(buildCourse(3));
        vi.mocked(listLessonSummariesByCourse).mockResolvedValue([]);

        // Act & Assert
        await expect(listCourseLessons(pool, 3)).resolves.toEqual([]);
    });

    it("should throw CourseNotFoundError and not read the lessons when the course does not exist", async () => {
        // Arrange
        vi.mocked(findCourseById).mockResolvedValue(null);

        // Act & Assert
        await expect(listCourseLessons(pool, INEXISTANT_ID)).rejects.toBeInstanceOf(CourseNotFoundError);
        expect(listLessonSummariesByCourse).not.toHaveBeenCalled();
    });

    it("should not need a class (no class lookup at all)", async () => {
        // Arrange
        vi.mocked(findCourseById).mockResolvedValue(buildCourse(3));
        vi.mocked(listLessonSummariesByCourse).mockResolvedValue([]);

        // Act
        await listCourseLessons(pool, 3);

        // Assert
        expect(findClassById).not.toHaveBeenCalled();
        expect(findClassIdByUserId).not.toHaveBeenCalled();
    });
});
