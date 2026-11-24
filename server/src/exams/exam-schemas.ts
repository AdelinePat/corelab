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

// POST /api/me/exams/:examId/submit
// JSON body: { "answers": [{ "questionId": 1, "choiceIds": [3, 4] }] }
export const submitExamSchema = {
    params: examIdSchema.params,
    body: {
        type: "object",
        required: ["answers"],
        additionalProperties: false,
        properties: {
            answers: {
                type: "array",
                maxItems: 1000,
                items: {
                    type: "object",
                    required: ["questionId", "choiceIds"],
                    additionalProperties: false,
                    properties: {
                        questionId: { type: "integer", minimum: 1 },
                        choiceIds: {
                            type: "array",
                            maxItems: 100,
                            uniqueItems: true,
                            items: { type: "integer", minimum: 1 },
                        },
                    },
                },
            },
        },
    },
};

// GET /api/lessons/:lessonId/exam and GET /api/me/lessons/:lessonId/exam
export const lessonIdSchema = {
    params: {
        type: "object",
        required: ["lessonId"],
        properties: {
            lessonId: { type: "integer", minimum: 1 },
        },
    },
};

// GET /api/exams and GET /api/exams?lessonId=12
export const listExamsSchema = {
    querystring: {
        type: "object",
        additionalProperties: false,
        properties: {
            lessonId: { type: "integer", minimum: 1 },
        },
    },
};
