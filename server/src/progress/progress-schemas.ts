export const myCourseProgressSchema = {
    params: {
        type: "object",
        required: ["courseId"],
        properties: { courseId: { type: "integer", minimum: 1 } },
    },
};

export const classProgressSchema = {
    params: {
        type: "object",
        required: ["classId"],
        properties: { classId: { type: "integer", minimum: 1 } },
    },
};

export const studentProgressSchema = {
    params: {
        type: "object",
        required: ["userId"],
        properties: { userId: { type: "integer", minimum: 1 } },
    },
};