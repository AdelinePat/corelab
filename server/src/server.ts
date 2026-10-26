import Fastify, { type FastifyError } from "fastify";
import { readRamConfig } from "./config/config";
import { createMysqlPool } from "./databases/mysql-connection";
import RamError from "./errors/ram-error";
import { HTTP_STATUS_BY_CODE } from "./errors/error-by-status";
import { registerUserRoutes } from "./users/user-routes";

const config = readRamConfig(process.env);
const host = config.server.host;
const port = config.server.port;

const pool = createMysqlPool(config.mysql);
await pool.query("SELECT 1");

const app = Fastify({ logger: true });

app.setErrorHandler((error, request, reply) => {
    if (error instanceof RamError) {
        if (error.cause) request.log.error(error.cause);  
        const status = HTTP_STATUS_BY_CODE[error.code];
        return reply.code(status).send({
            code: error.code,
            message: error.message,
            details: error.details,
        });
    }
    // Fastify's own errors (413 too large, 415 wrong type) have a statusCode
    const fastifyError = error as FastifyError;
    const status = fastifyError.statusCode ?? 500;
    if (status >= 500) {
        request.log.error(error); // keep the real error in the logs
        return reply.code(500).send({ message: "Internal server error" });
    }
    return reply.code(status).send({ message: fastifyError.message });
});

app.get("/api/health", async () => ({ status: "ok" }));
app.get("/api/hello", async () => ({ message: "hello world!" }));
registerUserRoutes(app, pool);

await app.listen({ host, port });
