import { type MysqlConfig } from "./mysql-config";
import { createPool, type Pool } from "mysql2/promise";

export type Queryable = Pick<Pool, "execute">; // anything that can run a statement

export function createMysqlPool(config: MysqlConfig): Pool {
    return createPool({
        host: config.host,
        user: config.user,
        password: config.password,
        database: config.database,
        waitForConnections: true,
        decimalNumbers: true,
        connectionLimit: 10,
        timezone: "Z",
    });
}
