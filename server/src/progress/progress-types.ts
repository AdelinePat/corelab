// ---------------------------------------------------------------------
// Progress = how many lessons of a course the student has passed.
//
// A lesson counts when it is not archived, its course is not archived,
// and it has at least one exam (a lesson without exam cannot be passed).
// A lesson is passed when the student passed ANY version of its exam:
// passing an older version is enough, and exam_attempts.passed is the
// snapshot taken at submission time, so it is never recomputed.
// Release dates do not matter: a lesson not released yet still counts
// in the total.
// ---------------------------------------------------------------------

// passed out of total. percent is null when there is nothing to pass yet (total = 0)
export type ProgressCount = {
    passed: number;
    total: number;
    percent: number | null; // rounded to an integer, 0..100
};

export type LatestAttempt = {
    score: number;
    passed: boolean; // result of that very attempt
    submittedAt: Date;
};

export type LessonProgress = {
    lessonId: number;
    title: string;
    position: number;
    passed: boolean; // at least one passed attempt, on any version of the exam
    attemptCount: number; // all attempts, all versions
    bestScore: number | null; // null when there is no attempt
    latestAttempt: LatestAttempt | null; // null when there is no attempt
};

// dashboard line: a course without its lessons
export type CourseProgressSummary = ProgressCount & {
    courseId: number;
    title: string;
};

// a course with the detail of each lesson
export type CourseProgress = CourseProgressSummary & {
    lessons: LessonProgress[];
};

// student side: GET /api/me/progress (list of CourseProgressSummary)
//               GET /api/me/courses/:courseId/progress (one CourseProgress)

// admin side: one line per student of the class
export type StudentProgressSummary = {
    userId: number;
    firstname: string;
    lastname: string;
    courses: CourseProgressSummary[];
};

export type ClassProgress = {
    classId: number;
    className: string;
    students: StudentProgressSummary[];
};

// admin side: one student, every course of their class, lesson by lesson
export type StudentProgress = {
    userId: number;
    firstname: string;
    lastname: string;
    classId: number | null; // null: the student is not in a class yet
    courses: CourseProgress[];
};

// ---------------------------------------------------------------------
// what the repository returns (flat rows, the service builds the shapes above)
// ---------------------------------------------------------------------

// one (student, course) pair of a class. courseId / courseTitle are null for a
// student of a class that has no (active) course: the student must still be listed
export type StudentCourseCounts = {
    userId: number;
    firstname: string;
    lastname: string;
    courseId: number | null;
    courseTitle: string | null;
    passed: number;
    total: number;
};

// one lesson line, with the course it belongs to (used to group the lines by course)
export type CourseLessonProgress = {
    courseId: number;
    lesson: LessonProgress;
};