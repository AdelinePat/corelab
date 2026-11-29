import type { Pool } from "mysql2/promise";
import { CourseNotAssignedError, InvalidCourseError } from "./course-error";
import type {
    Course,
    CourseWithActiveFlag,
    CourseWithLessons,
    NewCourse,
} from "./course-types";
import {
    findAllActiveCourses,
    findCourseById,
    findActiveCoursesByIds,
    findAllCoursesByIds,
    saveNewCourse,
} from "./course-repository";
import {
    CourseNotFoundError,
    CourseProblemCode,
    CoursesNotFoundError,
    type CourseProblem,
} from "./course-error";
import {
    assignCoursesToClassInDb,
    findCoursesByClassId,
    findAllCourseWithLessonsByCourseIdAndClassId,
    removeCoursesFromClassInDb,
    isCourseAssignedToClass,
    upsertLessonRelease,
    deleteLessonRelease,
} from "./class-course-repository";
import {
    ClassNotAssignedError,
    ClassNotFoundError,
} from "../classes/class-error";
import {
    findClassById,
    findClassIdByUserId,
} from "../classes/class-member-repository";
import type {
    Lesson,
    LessonMetadata,
    LessonRelease,
} from "../lessons/lesson-types";
import {
    findLessonById,
    listLessonSummariesByCourse,
} from "../lessons/lesson-repository";
import { LessonNotFoundError } from "../lessons/lesson-error";

async function checkClassExist(pool: Pool, classId: number): Promise<void> {
    const classroom = await findClassById(pool, classId);
    if (!classroom) throw new ClassNotFoundError(classId);
}

async function checkCourseExist(pool: Pool, courseId: number): Promise<void> {
    const course = await findCourseById(pool, courseId);
    if (!course) throw new CourseNotFoundError(courseId);
}

export async function getCourseById(
    pool: Pool,
    courseId: number,
): Promise<Course> {
    const course = await findCourseById(pool, courseId);
    if (!course) throw new CourseNotFoundError(courseId);
    return course;
}

export async function listAllActiveCourses(pool: Pool): Promise<Course[]> {
    return await findAllActiveCourses(pool);
}

export async function getCoursesByIds(
    pool: Pool,
    courseIds: number[],
): Promise<Course[]> {
    const uniqueIds = new Set(courseIds);
    if (uniqueIds.size === 0) return [];

    const courses = await findAllActiveCourses(pool);
    const coursesById = new Map(courses.map((course) => [course.id, course]));

    const missingIds: number[] = [];
    for (const id of uniqueIds) {
        if (!coursesById.has(id)) {
            missingIds.push(id);
        }
    }

    if (missingIds.length > 0) {
        throw new CoursesNotFoundError(missingIds);
    }

    return await findActiveCoursesByIds(pool, uniqueIds);
}

function findProblem(
    course: CourseWithActiveFlag | undefined,
): CourseProblemCode | null {
    if (!course) return CourseProblemCode.NotFound;
    if (course.isActive === false) return CourseProblemCode.Archived;
    return null;
}

export async function assignCoursesToClass(
    pool: Pool,
    classId: number,
    courseIds: number[],
): Promise<void> {
    if (courseIds.length === 0) return;
    const uniqueIds = new Set(courseIds);

    await checkClassExist(pool, classId);

    const courses = await findAllCoursesByIds(pool, uniqueIds);
    const coursesById = new Map(courses.map((course) => [course.id, course]));

    const coursesProblem: CourseProblem[] = [];
    for (const id of uniqueIds) {
        const reason = findProblem(coursesById.get(id));
        if (reason) coursesProblem.push({ courseId: id, reason });
    }

    if (coursesProblem.length > 0) {
        throw new InvalidCourseError(coursesProblem);
    }

    await assignCoursesToClassInDb(pool, classId, uniqueIds);
}

export async function removeCoursesFromClass(
    pool: Pool,
    classId: number,
    courseIds: number[],
): Promise<void> {
    if (courseIds.length === 0) return;
    const uniqueIds = new Set(courseIds);

    await checkClassExist(pool, classId);

    await removeCoursesFromClassInDb(pool, classId, uniqueIds);
}

export async function listCoursesByClassId(
    pool: Pool,
    classId: number,
): Promise<Course[]> {
    await checkClassExist(pool, classId);
    return await findCoursesByClassId(pool, classId);
}

export async function createCourse(
    pool: Pool,
    course: NewCourse,
): Promise<Course> {
    const id = await saveNewCourse(pool, course);
    return { id, ...course };
}

export async function listStudentCourses(
    pool: Pool,
    userId: number,
): Promise<Course[]> {
    const classId = await findClassIdByUserId(pool, userId);
    if (!classId) return [];
    return await findCoursesByClassId(pool, classId);
}

async function getClassIdFromUserId(
    pool: Pool,
    userId: number,
): Promise<number> {
    const classId = await findClassIdByUserId(pool, userId);
    if (!classId) throw new ClassNotAssignedError(userId);
    return classId;
}

async function getLessonMetadata(
    pool: Pool,
    courseId: number,
    classId: number,
): Promise<LessonMetadata[]> {
    const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
        pool,
        courseId,
        classId,
    );
    if (!lessons) throw new CourseNotAssignedError(courseId, classId);
     return lessons
        .filter((lesson) => lesson.id !== null)   // placeholder lesson: assigned, but no lessons
        .map((lesson): LessonMetadata => ({
            id: lesson.id,
            courseId: lesson.courseId,
            title: lesson.title,
            position: lesson.position,
            availableFrom: lesson.availableFrom,
        }));
}

export async function adminListCourseLessons(
    pool: Pool,
    courseId: number,
    classId: number,
): Promise<LessonMetadata[]> {
    await checkClassExist(pool, classId);
    await checkCourseExist(pool, courseId);
    return await getLessonMetadata(pool, courseId, classId);
}

// admin: every lesson of a course, without class (so no release date).
// Same idea as studentListCourseLessons: the course must exist (404 otherwise),
// then its lessons that are not archived, in their order.
export async function listCourseLessons(
    pool: Pool,
    courseId: number,
): Promise<Lesson[]> {
    await checkCourseExist(pool, courseId);
    return await listLessonSummariesByCourse(pool, courseId);
}

export async function studentListCourseLessons(
    pool: Pool,
    userId: number,
    courseId: number,
): Promise<CourseWithLessons> {
    const classId = await getClassIdFromUserId(pool, userId);
    const course = await getCourseById(pool, courseId);
    return {
        ...course,
        lessons: await getLessonMetadata(pool, courseId, classId),
    };
}

// release date of ONE lesson for ONE class. null = remove the restriction.
// A date in the past is allowed: it simply means "already available".
export async function setLessonRelease(
    pool: Pool,
    classId: number,
    lessonId: number,
    availableFrom: Date | null,
): Promise<LessonRelease> {
    await checkClassExist(pool, classId);

    const lesson = await findLessonById(pool, lessonId);
    if (!lesson) throw new LessonNotFoundError(lessonId);

    // a release date for a course the class does not have would be meaningless
    if (!(await isCourseAssignedToClass(pool, classId, lesson.courseId))) {
        throw new CourseNotAssignedError(lesson.courseId, classId);
    }

    if (availableFrom === null) {
        await deleteLessonRelease(pool, classId, lessonId);
    } else {
        await upsertLessonRelease(pool, classId, lessonId, availableFrom);
    }
    return { classId, lessonId, availableFrom };
}