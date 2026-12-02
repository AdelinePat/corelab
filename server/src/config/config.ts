import { type MysqlConfig, readMysqlConfig } from "../databases/mysql-config";
import { type MongoConfig, readMongoConfig } from "../databases/mongo-config";
import { type ServerConfig, readServerConfig } from "./server-config";
import { type JwtConfig, readJwtConfig } from "./jwt-config";
import { type MailConfig, readMailConfig } from "../mail/mail-config";
import { type TlsConfig, readTlsConfig } from "./tls-config";
import type { Env } from "./config-types";

export class ConfigError extends Error {
    constructor(
        public readonly kind: "missing" | "invalid",
        public readonly problems: readonly string[],
    ) {
        super(buildMessage(kind, problems));
        this.name = new.target.name; // same trick as in RamError
    }
}

export type RamConfig = {
    readonly server: ServerConfig;
    readonly tls: TlsConfig;
    readonly jwt: JwtConfig;
    readonly mysql: MysqlConfig;
    readonly mongo: MongoConfig;
    readonly mail: MailConfig;
};

function buildMessage(
    kind: "missing" | "invalid",
    problems: readonly string[],
): string {
    const header =
        kind === "missing"
            ? "Missing environment variables:"
            : "Invalid environment values:";
    return `${header}\n- ${problems.join("\n- ")}`;
}

export function readRamConfig(env: Env): RamConfig {
    const server = readServerConfig(env);
    const jwt = readJwtConfig(env);
    const mysql = readMysqlConfig(env);
    const mongo = readMongoConfig(env);
    const mail = readMailConfig(env);
    const results = [server, jwt, mysql, mongo, mail];
    const tls = readTlsConfig(env);

    if (
        !server.ok ||
        !tls.ok ||
        !jwt.ok ||
        !mysql.ok ||
        !mongo.ok ||
        !mail.ok
    ) {
        const missing = results.flatMap((r) => (r.ok ? [] : r.missing));
        if (missing.length > 0) throw new ConfigError("missing", missing);
        throw new ConfigError(
            "invalid",
            results.flatMap((r) => (r.ok ? [] : r.invalid)),
        );
    }

    return {
        server: server.config,
        tls: tls.config,
        jwt: jwt.config,
        mysql: mysql.config,
        mongo: mongo.config,
        mail: mail.config,
    };
}
