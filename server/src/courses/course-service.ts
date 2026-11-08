import type { Pool } from "mysql2/promise";
import { InvalidCourseError } from "./course-error";
import type { Course, CourseWithActiveFlag, NewCourse } from "./course-types";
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
    findLessonsByCourseIdAndClassId,
    removeCoursesFromClassInDb,
} from "./class-course-repository";
import { ClassNotFoundError } from "../classes/class-error";
import { findClassById } from "../classes/class-member-repository";
import type { LessonMetadata } from "../lessons/lesson-types";

async function checkClassExist(pool: Pool, classId: number): Promise<void> {
    const classroom = await findClassById(pool, classId);
    if (!classroom) throw new ClassNotFoundError(classId);
}

async function checkCourseExist(pool: Pool, courseId: number): Promise<void> {
    const course = await findCourseById(pool, courseId);
    if (!course) throw new CourseNotFoundError(courseId);
}

export async function listAllActiveCourses(pool: Pool): Promise<Course[]> {
    return await findAllActiveCourses(pool);
}

export async function getCourseById(
    pool: Pool,
    courseId: number,
): Promise<Course> {
    const course = await findCourseById(pool, courseId);
    if (!course) throw new CourseNotFoundError(courseId);
    return course;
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
    return { id, ...course}
}

export async function listLessonsByCourseIdAndClassId(
    pool: Pool,
    courseId: number,
    classId: number,
): Promise<LessonMetadata[]> {
    await checkClassExist(pool, classId);
    await checkCourseExist(pool, courseId);
    return await findLessonsByCourseIdAndClassId(pool, courseId, classId);
}
