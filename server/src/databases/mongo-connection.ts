import { MongoClient } from 'mongodb';
import type { MongoConfig } from './mongo-config';

export function createMongoClient(config: MongoConfig): MongoClient {
    const user = encodeURIComponent(config.user);
    const password = encodeURIComponent(config.password);

    return new MongoClient(`mongodb://${user}:${password}@${config.host}`, {
        authSource: config.database,
        serverSelectionTimeoutMS: 5000,
    });
}

// default mongo port 27017
