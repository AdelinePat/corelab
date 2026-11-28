import type { NewLesson, Lesson } from "../../src/lessons/lesson-types";

let lessonCounter = 0;
let positionCounter = 0;

export function buildNewLesson(courseId: number): NewLesson {
    lessonCounter += 1;
    return {
        courseId: courseId,
        title: `lesson #${lessonCounter}`,
        position: positionCounter++,
    };
}

function buildNewLessonWithId(courseId: number): NewLesson {
    return {
        courseId: courseId,
        title: `lesson #1`,
        position: 1,
    };
}

export function buildLesson(id: number, courseId: number): Lesson {
    return {
        id,
        ...buildNewLessonWithId(courseId),
    };
}
