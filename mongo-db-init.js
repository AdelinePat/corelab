// =====================================================================
// CoreLab LMS - MongoDB init (lesson bodies only)
//
// SQL is the source of truth: a lesson exists only if its row exists in
// the SQL `lessons` table. A document here is the body of that lesson,
// linked by lesson_id = lessons.id.
//
// Document shape:
// {
//   lesson_id:      number,   // SQL lessons.id (unique)
//   schema_version: number,   // bump when the node format changes
//   updated_at:     Date,
//   nodes: [                  // tree of whitelisted nodes
//     { type, level?, text?, url?, children?: [ ...same shape... ] }
//   ]
// }
//
// The node tree is recursive and $jsonSchema cannot validate recursion,
// so only the top level is checked here. Node types, URL schemes and
// nesting are validated by the application code (import / sanitize step).
// =====================================================================

db = db.getSiblingDB(process.env.MONGO_DB_LESSONS);

const lessonContentsSchema = {
    bsonType: "object",
    required: ["lesson_id", "schema_version", "updated_at", "nodes"],
    properties: {
        lesson_id:      { bsonType: "number", minimum: 1, description: "SQL lessons.id" },
        schema_version: { bsonType: "number", minimum: 1 },
        updated_at:     { bsonType: "date" },
        nodes:          { bsonType: "array", items: { bsonType: "object" } }
    }
};

db.createCollection("lesson_contents", {
    validator: { $jsonSchema: lessonContentsSchema },
    validationLevel: "strict",
    validationAction: "error"
});

// One body per lesson.
db.lesson_contents.createIndex({ lesson_id: 1 }, { unique: true });

db.createUser({
    user: process.env.MONGO_USER,
    pwd: process.env.MONGO_PASSWORD,
    roles: [
        {
            role: "readWrite",
            db: process.env.MONGO_DB_LESSONS
        }
    ]
});

print("Lessons database initialized successfully.");