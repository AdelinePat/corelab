import { routeSchema } from '../api-documentation/route-schemas';
import { ErrorResponseSchema } from '../api-documentation/error-response-schema';
import { Role } from '../users/user-types';
import { z } from 'zod';
import {
    CreatedExamSchema,
    ExamResultSchema,
    ExamSummarySchema,
    ExamWithQuestionsSchema,
    StudentExamSchema,
    ExamListItemSchema,
} from './exam-types';

import {
    ExamIdParamsSchema,
    ImportExamBodySchema,
    ImportExamParamsSchema,
    LessonIdParamsSchema,
    SubmitExamBodySchema,
    SubmitExamParamsSchema,
    UpdatePassThresholdBodySchema,
    UpdatePassThresholdParamsSchema,
    ListExamsQuerySchema,
} from './exam-schemas';

const tag = 'Exams';

export const importExamRouteSchema = routeSchema({
    tags: [tag],
    summary: 'Import an exam',
    description: 'Import exam questions from a CSV file for a lesson.',
    roles: [Role.Admin],
    consumes: ['multipart/form-data'],
    params: ImportExamParamsSchema,
    body: ImportExamBodySchema,
    response: {
        201: CreatedExamSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
        409: ErrorResponseSchema,
        415: ErrorResponseSchema,
    },
});

export const updatePassThresholdRouteSchema = routeSchema({
    tags: [tag],
    summary: 'Update exam pass threshold',
    description: 'Update the pass threshold of an existing exam.',
    roles: [Role.Admin],
    params: UpdatePassThresholdParamsSchema,
    body: UpdatePassThresholdBodySchema,
    response: {
        200: ExamSummarySchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
        422: ErrorResponseSchema,
    },
});

export const getExamRouteSchema = routeSchema({
    tags: [tag],
    summary: 'Get exam for admin',
    description: 'Get an exam, including the correct answers.',
    roles: [Role.Admin],
    params: ExamIdParamsSchema,
    response: {
        200: ExamWithQuestionsSchema,
        404: ErrorResponseSchema,
    },
});

export const getStudentExamRouteSchema = routeSchema({
    tags: [tag],
    summary: 'Get exam for student',
    description: 'Get an available exam without revealing the correct answers.',
    roles: [Role.Student],
    params: ExamIdParamsSchema,
    response: {
        200: StudentExamSchema,
        404: ErrorResponseSchema,
    },
});

export const submitExamRouteSchema = routeSchema({
    tags: [tag],
    summary: 'Submit exam answers',
    description: 'Submit answers and create a new exam attempt.',
    roles: [Role.Student],
    params: SubmitExamParamsSchema,
    body: SubmitExamBodySchema,
    response: {
        201: ExamResultSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});

export const getLessonExamRouteSchema = routeSchema({
    tags: [tag],
    summary: 'Get latest exam for lesson',
    description: 'Get the latest exam for a lesson, including correct answers.',
    roles: [Role.Admin],
    params: LessonIdParamsSchema,
    response: {
        200: ExamWithQuestionsSchema,
        404: ErrorResponseSchema,
    },
});

export const getStudentLessonExamRouteSchema = routeSchema({
    tags: [tag],
    summary: 'Get latest exam for student lesson',
    description:
        'Get the latest available exam for a lesson without revealing correct answers.',
    roles: [Role.Student],
    params: LessonIdParamsSchema,
    response: {
        200: StudentExamSchema,
        404: ErrorResponseSchema,
    },
});

export const listExamsRouteSchema = routeSchema({
    tags: [tag],
    summary: 'List exams',
    description:
        'List every exam version, without questions. Optionally filter by lesson with ?lessonId=.',
    roles: [Role.Admin],
    querystring: ListExamsQuerySchema,
    response: {
        200: z.array(ExamListItemSchema),
        400: ErrorResponseSchema,
    },
});
