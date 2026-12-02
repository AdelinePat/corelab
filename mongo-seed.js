// Demo content of the lessons of seed.sql (dev only).
// Runs once, when the Mongo volume is created (like seed.sql).
// lessonId = the fixed ids of seed.sql (100 to 103).

const lessons = db
    .getSiblingDB(process.env.MONGO_DB_LESSONS)
    .getCollection('lesson_contents');

const text = (value) => ({ type: 'TEXT', text: value });
const paragraph = (...children) => ({
    type: 'PARAGRAPH',
    content: { children },
});
const heading = (level, value) => ({
    type: 'HEADING',
    content: { level, children: [text(value)] },
});
const code = (language, value) => ({
    type: 'CODE_BLOCK',
    content: { language, code: value },
});
const list = (items) => ({
    type: 'LIST',
    content: {
        isOrdered: false,
        items: items.map((item) => ({ blocks: [paragraph(text(item))] })),
    },
});

const now = new Date();

lessons.insertMany([
    {
        lessonId: 100,
        schemaVersion: 1,
        updatedAt: now,
        blocks: [
            heading(1, 'What is PHP?'),
            paragraph(
                { type: 'BOLD', children: [text('PHP')] },
                text(
                    ' is a programming language that runs on the server. It builds the page before sending it to the browser.',
                ),
            ),
            heading(2, 'Your first script'),
            code('php', '<?php\necho "Hello Corelab!";'),
            paragraph(
                text('PHP code starts with '),
                { type: 'CODE', children: [text('<?php')] },
                text('.'),
            ),
        ],
    },
    {
        lessonId: 101,
        schemaVersion: 1,
        updatedAt: now,
        blocks: [
            heading(1, 'Variables'),
            paragraph(
                text(
                    'A variable stores a value. In PHP, its name always starts with ',
                ),
                { type: 'CODE', children: [text('$')] },
                text('.'),
            ),
            code(
                'php',
                '<?php\n$name = "Ada";\n$age = 36;\necho "$name is $age";',
            ),
            heading(2, 'Naming rules'),
            list([
                'Starts with $ then a letter or _',
                'Letters, numbers and _ only',
                'Case sensitive: $Name and $name are different',
            ]),
        ],
    },
    {
        lessonId: 102,
        schemaVersion: 1,
        updatedAt: now,
        blocks: [
            heading(1, 'Conditions'),
            paragraph(
                text('A condition runs some code only when something is true.'),
            ),
            code(
                'php',
                '<?php\nif ($age >= 18) {\n    echo "Adult";\n} else {\n    echo "Minor";\n}',
            ),
            heading(2, 'Comparison operators'),
            list([
                '=== equal (same value and same type)',
                '!== different',
                '< > <= >= smaller / greater',
            ]),
        ],
    },
    {
        lessonId: 103,
        schemaVersion: 1,
        updatedAt: now,
        blocks: [
            heading(1, 'Getting started with Git'),
            paragraph(
                text(
                    'Git keeps the history of your code: you can go back in time and work with others.',
                ),
            ),
            heading(2, 'The 3 commands of every day'),
            code(
                'bash',
                'git add .\ngit commit -m "feat: my change"\ngit push',
            ),
            paragraph(
                text('No MCQ for this lesson: click '),
                { type: 'BOLD', children: [text('Mark as read')] },
                text(' when you are done.'),
            ),
        ],
    },
]);
