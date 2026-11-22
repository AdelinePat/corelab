import type { Pool } from "mysql2/promise";
import {
    ClassNotAssignedError,
    ClassNotFoundError,
} from "../classes/class-error";
import {
    findClassById,
    findClassIdByUserId,
} from "../classes/class-member-repository";
import {
    CourseNotAssignedError,
    CourseNotFoundError,
} from "../courses/course-error";
import {
    findCoursesByClassId,
    isCourseAssignedToClass,
} from "../courses/class-course-repository";
import { findCourseById } from "../courses/course-repository";
import { findUserById } from "../users/user-repository";
import { UsersDoesNotExistError } from "../users/user-error";
import { Role } from "../users/user-types";
import {
    findLessonProgress,
    findStudentCourseCounts,
} from "./progress-repository";
import type {
    ClassProgress,
    CourseProgress,
    CourseProgressSummary,
    LessonProgress,
    ProgressCount,
    StudentCourseCounts,
    StudentProgress,
    StudentProgressSummary,
} from "./progress-types";

function toProgressCount(passed: number, total: number): ProgressCount {
    // nothing to pass yet: no percentage rather than a division by zero
    const percent = total === 0 ? null : Math.round((passed * 100) / total);
    return { passed, total, percent };
}

// the (student, course) lines that really have a course
function toCourseSummaries(
    rows: StudentCourseCounts[],
): CourseProgressSummary[] {
    const summaries: CourseProgressSummary[] = [];
    for (const row of rows) {
        if (row.courseId === null || row.courseTitle === null) continue; // student of a class without course
        summaries.push({
            courseId: row.courseId,
            title: row.courseTitle,
            ...toProgressCount(row.passed, row.total),
        });
    }
    return summaries;
}

function buildCourseProgress(
    course: { id: number; title: string },
    lessons: LessonProgress[],
): CourseProgress {
    const passed = lessons.filter((lesson) => lesson.passed).length;
    return {
        courseId: course.id,
        title: course.title,
        ...toProgressCount(passed, lessons.length), // the counts come from the very lessons we return
        lessons,
    };
}

// student: dashboard, passed / total for each course of my class
export async function getMyProgress(
    pool: Pool,
    userId: number,
): Promise<CourseProgressSummary[]> {
    const classId = await findClassIdByUserId(pool, userId);
    if (!classId) return []; // same as GET /api/me/courses

    const rows = await findStudentCourseCounts(pool, classId, userId);
    return toCourseSummaries(rows);
}

// student: one course, lesson by lesson
export async function getMyCourseProgress(
    pool: Pool,
    userId: number,
    courseId: number,
): Promise<CourseProgress> {
    const classId = await findClassIdByUserId(pool, userId);
    if (!classId) throw new ClassNotAssignedError(userId);

    const course = await findCourseById(pool, courseId);
    if (!course) throw new CourseNotFoundError(courseId);
    if (!(await isCourseAssignedToClass(pool, classId, courseId))) {
        throw new CourseNotAssignedError(courseId, classId);
    }

    const lines = await findLessonProgress(pool, userId, classId, courseId);
    return buildCourseProgress(
        course,
        lines.map((line) => line.lesson),
    );
}

// admin: every student of a class, passed / total for each course
export async function getClassProgress(
    pool: Pool,
    classId: number,
): Promise<ClassProgress> {
    const classroom = await findClassById(pool, classId);
    if (!classroom) throw new ClassNotFoundError(classId);

    const rows = await findStudentCourseCounts(pool, classId, null);

    // rows come ordered by student: one group per student, in that order
    const rowsByStudent = new Map<number, StudentCourseCounts[]>();
    for (const row of rows) {
        const studentRows = rowsByStudent.get(row.userId) ?? [];
        studentRows.push(row);
        rowsByStudent.set(row.userId, studentRows);
    }

    const students: StudentProgressSummary[] = [];
    for (const studentRows of rowsByStudent.values()) {
        const { userId, firstname, lastname } = studentRows[0];
        students.push({
            userId,
            firstname,
            lastname,
            courses: toCourseSummaries(studentRows),
        });
    }

    return { classId, className: classroom.name, students };
}

// admin: one student, every course of their class, lesson by lesson
export async function getStudentProgress(
    pool: Pool,
    userId: number,
): Promise<StudentProgress> {
    const user = await findUserById(pool, userId);
    // only a student has a progress: an admin (or an archived user) is "not found"
    if (!user || user.role !== Role.Student) {
        throw new UsersDoesNotExistError(new Set([userId]));
    }
    const { firstname, lastname } = user;

    const classId = await findClassIdByUserId(pool, userId);
    if (!classId) {
        return { userId, firstname, lastname, classId: null, courses: [] };
    }

    const courses = await findCoursesByClassId(pool, classId);
    const lines = await findLessonProgress(pool, userId, classId, null);

    const lessonsByCourse = new Map<number, LessonProgress[]>();
    for (const { courseId, lesson } of lines) {
        const lessons = lessonsByCourse.get(courseId) ?? [];
        lessons.push(lesson);
        lessonsByCourse.set(courseId, lessons);
    }

    return {
        userId,
        firstname,
        lastname,
        classId,
        // a course without countable lesson is still listed (0 / 0)
        courses: courses.map((course) =>
            buildCourseProgress(course, lessonsByCourse.get(course.id) ?? []),
        ),
    };
}