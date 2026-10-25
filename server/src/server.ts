import Fastify from "fastify";
import argon2 from "argon2";
import { readRamConfig } from "./config/config";
import { createMysqlPool } from "./databases/mysql-connection";

const config = readRamConfig(process.env);
const host = config.server.host;
const port = config.server.port;

const pool = createMysqlPool(config.mysql);
await pool.query("SELECT 1");

const app = Fastify({ logger: true });

app.get("/api/health", async () => ({ status: "ok" }));
app.get("/api/hello", async () => ({ message: "hello world!" }));
app.get("/api/hash", async () => {
    console.time("hash");
    const result = await argon2.hash("test");
    console.timeEnd("hash");
    return { message: "test", hashed: result };
});

await app.listen({ host, port });
