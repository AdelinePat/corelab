export const classCoursesSchema = {
    params: {
        type: "object",
        required: ["classId"],
        properties: {
            classId: { type: "integer", minimum: 1 },
        },
    },
    body: {
        type: "object",
        required: ["courseIds"],
        properties: {
            courseIds: {
                type: "array",
                items: { type: "integer", minimum: 1 },
                minItems: 1,
                maxItems: 1000,
            },
        },
    },
};


export const createClassSchema = {
    body: {
        type: "object",
        required: ["name"],
        properties: {
            name: { type: "string", minLength: 1 },
        },
    },
};

export const classMembersSchema = {
    params: {
        type: "object",
        required: ["classId"],
        properties: { classId: { type: "integer", minimum: 1 } },
    },
    body: {
        type: "object",
        required: ["userIds"],
        properties: {
            userIds: {
                type: "array",
                items: { type: "integer", minimum: 1 },
                minItems: 1,
                maxItems: 1000,
            },
        },
    },
};

export const getClassSchema = {
    params: {
        type: "object",
        required: ["classId"],
        properties: { classId: { type: "integer", minimum: 1 } },
    },
};

export const getLessonFromClassAndCourseSchema = {
    params: {
        type: "object",
        required: ["classId", "courseId"],
        properties: { classId: { type: "integer", minimum: 1 }, courseId: { type: "integer", minimum: 1 } },
    },
};
// PUT /api/classes/:classId/lessons/:lessonId/release
// { "availableFrom": "2026-12-01T09:00:00Z" }  or  { "availableFrom": null }
export const setLessonReleaseSchema = {
    params: {
        type: "object",
        required: ["classId", "lessonId"],
        properties: {
            classId: { type: "integer", minimum: 1 },
            lessonId: { type: "integer", minimum: 1 },
        },
    },
    body: {
        type: "object",
        additionalProperties: false,
        required: ["availableFrom"],
        properties: {
            // date-time requires an explicit offset ("Z" or "+01:00"): no timezone guessing
            availableFrom: { type: ["string", "null"], format: "date-time" },
        },
    },
};