import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    changeExamPassThreshold,
    getExamForAdmin,
    getExamForStudent,
    getLatestExamForAdmin,
    getLatestExamForStudent,
    importExamFromCsv,
    listExams,
    submitExam,
} from "./exam-service";
import {
    importExamRouteSchema,
    updatePassThresholdRouteSchema,
    getExamRouteSchema,
    getStudentExamRouteSchema,
    listExamsRouteSchema,
    submitExamRouteSchema,
    getLessonExamRouteSchema,
    getStudentLessonExamRouteSchema,
} from "./exam-route-schemas";
import { type SubmittedAnswer } from "./exam-types";
import { notificationHub } from "../notifications/notification-hub";
import { toExamResultNotification } from "../notifications/notification-messages";
import { emailNotification } from "../notifications/notification-email";
import { NO_MAIL, type MailContext } from "../mail/mailer";
import { ErrorCode } from "../errors/error-code";
import RamError from "../errors/ram-error";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import type { ImportExamBody } from "./exam-schemas";
import { toFastifyJsonSchema } from "../api-documentation/route-schemas";
import {
    CreatedExamSchema,
    ExamResultSchema,
    ExamSummarySchema,
    ExamWithQuestionsSchema,
    StudentExamSchema,
    ExamListItemSchema,
} from "./exam-types";

function importExamRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Params: { lessonId: number }; Body: ImportExamBody }>(
        "/api/lessons/:lessonId/exam/import",
        {
            schema: importExamRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const { title, passThreshold, file } = request.body;

            // A plain text field named "file" would arrive as a string, not a Buffer
            if (!Buffer.isBuffer(file)) {
                throw new RamError(
                    ErrorCode.UnsupportedMediaType,
                    'The "file" field must be an uploaded CSV file',
                );
            }

            const csv = new TextDecoder().decode(file); // bytes to text
            const created = await importExamFromCsv(
                pool,
                { lessonId: request.params.lessonId, title, passThreshold },
                csv,
            );
            return reply.code(201).send(created);
        },
    );
}

function updatePassThresholdRoute(app: FastifyInstance, pool: Pool) {
    app.put<{ Params: { examId: number }; Body: { passThreshold: number } }>(
        "/api/exams/:examId",
        {
            schema: updatePassThresholdRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const exam = await changeExamPassThreshold(
                pool,
                request.params.examId,
                request.body.passThreshold,
            );
            return reply.code(200).send(exam);
        },
    );
}

// admin: list of the exams, all versions, optionally of one lesson
function listExamsRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Querystring: { lessonId?: number } }>(
        "/api/exams",
        {
            schema: listExamsRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const exams = await listExams(pool, request.query.lessonId ?? null);
            return reply.code(200).send(exams);
        },
    );
}

function getExamRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { examId: number } }>(
        "/api/exams/:examId",
        {
            schema: getExamRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const exam = await getExamForAdmin(pool, request.params.examId);
            return reply.code(200).send(exam);
        },
    );
}

function getStudentExamRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { examId: number } }>(
        "/api/me/exams/:examId",
        {
            schema: getStudentExamRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub); // the student id comes from the token, never from the URL
            const exam = await getExamForStudent(
                pool,
                userId,
                request.params.examId,
            );
            return reply.code(200).send(exam);
        },
    );
}

function submitExamRoute(app: FastifyInstance, pool: Pool, mail: MailContext) {
    app.post<{
        Params: { examId: number };
        Body: { answers: SubmittedAnswer[] };
    }>(
        "/api/me/exams/:examId/submit",
        {
            schema: submitExamRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub); // the student id comes from the token, never from the URL
            const result = await submitExam(
                pool,
                userId,
                request.params.examId,
                request.body.answers,
            );
            // RAM-21: the front celebrates (or not) when this message arrives
            const notification = toExamResultNotification(result);
            notificationHub.sendToUser(userId, notification);
            // the same news by email, without making the student wait for the mail server
            void emailNotification(pool, mail, userId, notification);
            return reply.code(201).send(result); // a new attempt was created
        },
    );
}

// the current exam of a lesson: the front knows the lesson, not the exam id
function getLessonExamRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { lessonId: number } }>(
        "/api/lessons/:lessonId/exam",
        {
            schema: getLessonExamRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const exam = await getLatestExamForAdmin(
                pool,
                request.params.lessonId,
            );
            return reply.code(200).send(exam);
        },
    );
}

function getStudentLessonExamRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { lessonId: number } }>(
        "/api/me/lessons/:lessonId/exam",
        {
            schema: getStudentLessonExamRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub); // the student id comes from the token, never from the URL
            const exam = await getLatestExamForStudent(
                pool,
                userId,
                request.params.lessonId,
            );
            return reply.code(200).send(exam);
        },
    );
}

export function registerExamRoutes(app: FastifyInstance, pool: Pool, mail: MailContext = NO_MAIL) {
    app.addSchema({
        ...toFastifyJsonSchema(CreatedExamSchema),
        $id: "CreatedExam",
    });
    app.addSchema({
        ...toFastifyJsonSchema(ExamSummarySchema),
        $id: "ExamSummary",
    });
    app.addSchema({
        ...toFastifyJsonSchema(ExamWithQuestionsSchema),
        $id: "ExamWithQuestion",
    });
    app.addSchema({
        ...toFastifyJsonSchema(StudentExamSchema),
        $id: "StudentExam",
    });
    app.addSchema({
        ...toFastifyJsonSchema(ExamResultSchema),
        $id: "ExamResult",
    });
    app.addSchema({
        ...toFastifyJsonSchema(ExamListItemSchema),
        $id: "ExamListItem",
    });

    importExamRoute(app, pool);
    updatePassThresholdRoute(app, pool);
    listExamsRoute(app, pool);
    getExamRoute(app, pool);
    getStudentExamRoute(app, pool);
    getLessonExamRoute(app, pool);
    getStudentLessonExamRoute(app, pool);
    submitExamRoute(app, pool, mail);
}
