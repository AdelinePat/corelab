import Fastify from "fastify";

const host = process.env.HOST;
const port = Number(process.env.PORT);

if (!host || !port) {
  throw new Error("HOST and PORT must be set");
}

const app = Fastify({ logger: true });

app.get("/api/health", async () => ({ status: "ok" }));

await app.listen({ host, port });