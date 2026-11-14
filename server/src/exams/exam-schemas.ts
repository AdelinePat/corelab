export const MAX_PASS_THRESHOLD = 100;

// shape the query string must have: /api/exams/import?lessonId=12&title=...&passThreshold=70
export const importExamSchema = {
    querystring: {
        type: 'object',
        required: ['lessonId', 'title', 'passThreshold'],
        properties: {
            lessonId: { type: 'integer', minimum: 1 },
            title: { type: 'string', minLength: 1, maxLength: 255 },
            passThreshold: {
                type: 'integer',
                minimum: 0,
                maximum: MAX_PASS_THRESHOLD,
            },
        },
    },
};
