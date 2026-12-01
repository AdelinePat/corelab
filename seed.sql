-- Fake admin and student for testing purposes, password is "CoreLab-Test-2026!"
INSERT INTO users (lastname, firstname, email, password_hash, role, password_changed_at)
VALUES ('Admin', 'CoreLab', 'admin.test@email.com', '$argon2id$v=19$m=65536,p=4,t=3$QBEruN2RHvOR0rdCuiH5Dw$2OBQ/UKLDDVcmaEfexSi7p3PfeueByYOPSKh9+ZpRFA', 'admin', NOW());

INSERT INTO users (lastname, firstname, email, password_hash, role, password_changed_at)
VALUES ('Student', 'CoreLab', 'student.test@email.com', '$argon2id$v=19$m=65536,p=4,t=3$QBEruN2RHvOR0rdCuiH5Dw$2OBQ/UKLDDVcmaEfexSi7p3PfeueByYOPSKh9+ZpRFA', 'student', NOW());

-- =====================================================================
-- Demo data (dev only): one class with the test student, two courses.
-- Fixed ids (100+) so that mongo-seed.js can add the content of each lesson.
--
--   Class "Demo class"  ← student.test@email.com
--   ├─ Course "PHP basics" (3 lessons, each with a 2-question MCQ, threshold 2/2)
--   │    1. What is PHP?   MCQ PASSED  (2/2)
--   │    2. Variables      MCQ FAILED  (1/2)  → lesson 3 stays locked
--   │    3. Conditions     MCQ not taken yet
--   └─ Course "Git essentials" (1 lesson WITHOUT MCQ: to "mark as read")
-- =====================================================================

SET @student_id = (SELECT id FROM users WHERE email = 'student.test@email.com');

-- class + the student in it
INSERT INTO classes (id, name) VALUES (100, 'Demo class');
INSERT INTO class_members (class_id, user_id) VALUES (100, @student_id);

-- courses
INSERT INTO courses (id, title, description) VALUES
    (100, 'PHP basics', 'Learn the basics of PHP: what it is, variables and conditions.'),
    (101, 'Git essentials', 'Save and share your code with Git.');

-- both courses are assigned to the class
INSERT INTO class_courses (class_id, course_id) VALUES (100, 100), (100, 101);

-- lessons (no lesson_release row = available right away)
INSERT INTO lessons (id, course_id, title, `position`) VALUES
    (100, 100, 'What is PHP?', 1),
    (101, 100, 'Variables', 2),
    (102, 100, 'Conditions', 3),
    (103, 101, 'Getting started with Git', 1);

-- one MCQ per PHP lesson: 2 questions = 2 points, threshold 2 (everything right)
INSERT INTO exams (id, lesson_id, version, title, pass_threshold, max_score) VALUES
    (100, 100, 1, 'What is PHP? - MCQ', 2, 2),
    (101, 101, 1, 'Variables - MCQ', 2, 2),
    (102, 102, 1, 'Conditions - MCQ', 2, 2);

-- ---------- MCQ 1: What is PHP? ----------
INSERT INTO questions (id, exam_id, prompt) VALUES (100, 100, 'What is PHP?');
INSERT INTO choices (question_id, label, is_correct) VALUES
    (100, 'A language that runs on the server', TRUE),
    (100, 'A database', FALSE),
    (100, 'A web browser', FALSE);

INSERT INTO questions (id, exam_id, prompt) VALUES (101, 100, 'Which tags can open PHP code?');
INSERT INTO choices (question_id, label, is_correct) VALUES
    (101, '<?php', TRUE),
    (101, '<?=', TRUE),
    (101, '<php>', FALSE);

-- ---------- MCQ 2: Variables ----------
INSERT INTO questions (id, exam_id, prompt) VALUES (102, 101, 'Which character starts a PHP variable?');
INSERT INTO choices (question_id, label, is_correct) VALUES
    (102, '$', TRUE),
    (102, '@', FALSE),
    (102, '#', FALSE);

INSERT INTO questions (id, exam_id, prompt) VALUES (103, 101, 'Which of these are valid variable names?');
INSERT INTO choices (question_id, label, is_correct) VALUES
    (103, '$name', TRUE),
    (103, '$_count', TRUE),
    (103, '$2fast', FALSE);

-- ---------- MCQ 3: Conditions ----------
INSERT INTO questions (id, exam_id, prompt) VALUES (104, 102, 'Which keyword starts a condition?');
INSERT INTO choices (question_id, label, is_correct) VALUES
    (104, 'if', TRUE),
    (104, 'loop', FALSE),
    (104, 'case', FALSE);

INSERT INTO questions (id, exam_id, prompt) VALUES (105, 102, 'Which operators compare two values?');
INSERT INTO choices (question_id, label, is_correct) VALUES
    (105, '===', TRUE),
    (105, '!=', TRUE),
    (105, '=', FALSE);

-- ---------- results of the student ----------
-- MCQ 1 passed (2/2), MCQ 2 failed (1/2): lesson 3 stays locked until MCQ 2 is passed
INSERT INTO exam_attempts (user_id, exam_id, score, passed, submitted_at) VALUES
    (@student_id, 100, 2.0, TRUE,  NOW() - INTERVAL 2 DAY),
    (@student_id, 101, 1.0, FALSE, NOW() - INTERVAL 1 DAY);
