import { readRamConfig } from './config/config';
import { createMysqlPool } from './databases/mysql-connection';
import { createMongoClient } from './databases/mongo-connection';
import { buildApp } from './app';
import { startLessonReleaseNotifier } from './notifications/lesson-release-notifier';
import { notificationHub } from './notifications/notification-hub';
import { createNodemailerMailer } from './mail/nodemailer-mailer';

const config = readRamConfig(process.env);
const pool = createMysqlPool(config.mysql);
const mongoClient = createMongoClient(config.mongo);
await mongoClient.connect();
const mongoDb = mongoClient.db(config.mongo.database);
const mailer = createNodemailerMailer(config.mail);
const mail = { mailer, appBaseUrl: config.mail.appBaseUrl };
const app = buildApp(pool, mongoDb, config, mail, true);
const stopLessonReleaseNotifier = startLessonReleaseNotifier(
    pool,
    notificationHub,
);

app.addHook('onClose', async () => {
    stopLessonReleaseNotifier();
    await mongoClient.close();
    await pool.end();
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
        void app.close();
    });
}

await app.listen({ host: config.server.host, port: config.server.port });
