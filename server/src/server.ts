import { readRamConfig } from "./config/config";
import { createMysqlPool } from "./databases/mysql-connection";
import { createMongoClient } from "./databases/mongo-connection";
import { buildApp } from "./app";
import {
    RELEASE_CHECK_INTERVAL_MS,
    startLessonReleaseNotifier,
} from "./notifications/lesson-release-notifier";
import { notificationHub } from "./notifications/notification-hub";
import { createNodemailerMailer } from "./mail/nodemailer-mailer";
import { readFileSync } from "node:fs";

const config = readRamConfig(process.env);
const pool = createMysqlPool(config.mysql);
const mongoClient = createMongoClient(config.mongo);
await mongoClient.connect();
const mongoDb = mongoClient.db(config.mongo.database);

const mail = {
    mailer: createNodemailerMailer(config.mail),
    appBaseUrl: config.mail.appBaseUrl,
};

const httpsOptions = config.tls.enabled
    ? {
          key: readFileSync(config.tls.keyPath),
          cert: readFileSync(config.tls.certPath),
      }
    : undefined;

const app = buildApp(pool, mongoDb, config, true, mail, httpsOptions);
const stopLessonReleaseNotifier = startLessonReleaseNotifier(
    pool,
    notificationHub,
    RELEASE_CHECK_INTERVAL_MS,
    mail,
);

app.addHook("onClose", async () => {
    stopLessonReleaseNotifier();
    await mongoClient.close();
    await pool.end();
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
        void app.close();
    });
}

await app.listen({ host: config.server.host, port: config.server.port });
