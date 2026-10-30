import { readRamConfig } from './config/config';
import { createMysqlPool } from './databases/mysql-connection';
import { createMongoClient } from './databases/mongo-connection';
import { buildApp } from './app';

const config = readRamConfig(process.env);
const pool = createMysqlPool(config.mysql);
const mongoClient = createMongoClient(config.mongo);
await mongoClient.connect();
const mongoDb = mongoClient.db(config.mongo.database);

const app = buildApp(pool, config);
await app.listen({ host: config.server.host, port: config.server.port });

