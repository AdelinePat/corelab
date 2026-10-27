import { readRamConfig } from './config/config';
import { createMysqlPool } from './databases/mysql-connection';
import { buildApp } from './app';

const config = readRamConfig(process.env);
const pool = createMysqlPool(config.mysql);

const app = buildApp(pool, config);
await app.listen({ host: config.server.host, port: config.server.port });
