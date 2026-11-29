// =====================================================================
// CoreLab LMS - MongoDB init (lesson bodies only)
// =====================================================================

db = db.getSiblingDB(process.env.MONGO_DB_LESSONS);

const lessonContentsSchema = {
    bsonType: "object",
    required: ["lessonId", "schemaVersion", "updatedAt", "blocks"],
    properties: {
        lessonId: { bsonType: "number", minimum: 1 },
        schemaVersion: { bsonType: "number", minimum: 1 },
        updatedAt: { bsonType: "date" },
        blocks: { bsonType: "array", items: { bsonType: "object" } },
    },
};

db.createCollection("lesson_contents", {
    validator: { $jsonSchema: lessonContentsSchema },
    validationLevel: "strict",
    validationAction: "error",
});

// One body per lesson.
db.lesson_contents.createIndex({ lessonId: 1 }, { unique: true });

db.createUser({
    user: process.env.MONGO_USER,
    pwd: process.env.MONGO_PASSWORD,
    roles: [
        {
            role: "readWrite",
            db: process.env.MONGO_DB_LESSONS,
        },
    ],
});

print("Lessons database initialized successfully.");
