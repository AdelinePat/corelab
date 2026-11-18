export const MAX_PASS_THRESHOLD = 1000; // if TOEIC like exam, treshold can be 750,650,900

// POST /api/lessons/:lessonId/exam/import  (multipart/form-data: title, passThreshold, file)
export const importExamSchema = {
    params: {
        type: "object",
        required: ["lessonId"],
        properties: {
            lessonId: { type: "integer", minimum: 1 },
        },
    },
    body: {
        type: "object",
        required: ["title", "passThreshold", "file"],
        properties: {
            title: { type: "string", minLength: 1, maxLength: 255 },
            // form fields arrive as text, the schema converts "70" to 70
            passThreshold: {
                type: "integer",
                minimum: 0,
                maximum: MAX_PASS_THRESHOLD,
            },
            file: {}, // no JSON schema type exists for a Buffer; presence is enough
        },
    },
};

// PUT /api/exams/:examId  (JSON body: { "passThreshold": 80 })
export const updatePassThresholdSchema = {
    params: {
        type: "object",
        required: ["examId"],
        properties: {
            examId: { type: "integer", minimum: 1 },
        },
    },
    body: {
        type: "object",
        required: ["passThreshold"],
        properties: {
            passThreshold: {
                type: "integer",
                minimum: 0,
                maximum: MAX_PASS_THRESHOLD,
            },
        },
    },
};

// GET /api/exams/:examId and GET /api/me/exams/:examId
export const examIdSchema = {
    params: {
        type: "object",
        required: ["examId"],
        properties: {
            examId: { type: "integer", minimum: 1 },
        },
    },
};
