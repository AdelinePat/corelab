import Fastify from 'fastify';
import argon2 from 'argon2';

const host = process.env.HOST;
const port = Number(process.env.PORT);

if (!host || !port) {
    throw new Error('HOST and PORT must be set');
}

const app = Fastify({ logger: true });

app.get('/api/health', async () => ({ status: 'ok' }));
app.get('/api/hello', async () => ({ message: 'hello world!' }));
app.get('/api/hash', async () => {
    console.time('hash');
    const result = await argon2.hash('test');
    console.timeEnd('hash');
    return { message: 'test', hashed: result };
});

await app.listen({ host, port });
