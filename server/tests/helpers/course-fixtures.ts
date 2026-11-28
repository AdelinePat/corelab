import type { NewCourse } from "../../src/courses/course-types";

let courseCounter = 0;

export function buildNewCourse(): NewCourse {
    courseCounter += 1
    return {
        title: `Any course title #${courseCounter}`,
        description: "Whatever course description",
    };
}