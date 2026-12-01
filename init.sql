-- =====================================================================
-- CoreLab LMS - relational schema (MySQL 9, relies on server defaults:
-- InnoDB engine, utf8mb4 charset, utf8mb4_0900_ai_ci collation)
--
-- Design rules:
--   * The DB enforces structure only: PK, FK, UNIQUE, NOT NULL.
--   * Value rules (role values, score/threshold ranges, "at least one
--     correct choice", lesson ordering...) live in the business code.
--   * Users, courses and lessons are archived (deleted_at), never deleted.
--   * Lesson bodies live in MongoDB (collection lesson_contents),
--     linked by lessons.id. SQL is the source of truth for existence.
--   * All datetimes are stored in UTC (the application must do the same).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Users & classes
-- ---------------------------------------------------------------------

CREATE TABLE users (
    id                  BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    lastname            VARCHAR(255) NOT NULL,
    firstname           VARCHAR(255) NOT NULL,
    email               VARCHAR(255) NOT NULL,
    password_hash       VARCHAR(255) NOT NULL,
    `role`              VARCHAR(50)  NOT NULL,                -- allowed values validated in code
    password_changed_at DATETIME     NULL,                    -- NULL = user never chose a password
    created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_modified       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,  -- updated by code
    deleted_at          DATETIME     NULL,                    -- NULL = active (archived otherwise)
    UNIQUE KEY uq_users_email (email)                         -- case-insensitive with default collation
);

CREATE TABLE classes (
    id   BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    UNIQUE KEY uq_classes_name (name)
);

CREATE TABLE class_members (
    class_id BIGINT UNSIGNED NOT NULL,
    user_id  BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (class_id, user_id),
    CONSTRAINT fk_class_members_class FOREIGN KEY (class_id) REFERENCES classes (id) ON DELETE CASCADE,
    CONSTRAINT fk_class_members_user  FOREIGN KEY (user_id)  REFERENCES users (id)   ON DELETE CASCADE,
    CONSTRAINT uq_class_members_user UNIQUE (user_id)
);

-- ---------------------------------------------------------------------
-- Courses & lessons (lesson body is stored in MongoDB)
-- ---------------------------------------------------------------------

CREATE TABLE courses (
    id          BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    title       VARCHAR(255) UNIQUE NOT NULL,
    description TEXT         NULL,
    deleted_at  DATETIME     NULL                           -- NULL = active
);

CREATE TABLE class_courses (
    class_id  BIGINT UNSIGNED NOT NULL,
    course_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (class_id, course_id),
    CONSTRAINT fk_class_courses_class  FOREIGN KEY (class_id)  REFERENCES classes (id) ON DELETE CASCADE,
    CONSTRAINT fk_class_courses_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE
);

CREATE TABLE lessons (
    id         BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    course_id  BIGINT UNSIGNED NOT NULL,
    title      VARCHAR(255) NOT NULL,
    `position` INT          NOT NULL,                         -- order in the course, kept consistent by code
    deleted_at DATETIME     NULL,                             -- NULL = active
    updated_at DATETIME     NOT NULL default NOW(),
    CONSTRAINT uq_lessons_course_title UNIQUE (course_id, title),
    CONSTRAINT fk_lessons_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE RESTRICT
);

-- No row for (lesson, class) = lesson available immediately.
CREATE TABLE lesson_release (
    lesson_id      BIGINT UNSIGNED NOT NULL,
    class_id       BIGINT UNSIGNED NOT NULL,
    available_from DATETIME     NOT NULL,
    PRIMARY KEY (lesson_id, class_id),
    CONSTRAINT fk_lesson_release_lesson FOREIGN KEY (lesson_id) REFERENCES lessons (id) ON DELETE CASCADE,
    CONSTRAINT fk_lesson_release_class  FOREIGN KEY (class_id)  REFERENCES classes (id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- Exams (versioned) and MCQ content
-- Editing an exam = creating a new version (copy + modify).
-- Highest version of a lesson = current exam.
-- ---------------------------------------------------------------------

CREATE TABLE exams (
    id             BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    lesson_id      BIGINT UNSIGNED NOT NULL,
    version        INT          NOT NULL DEFAULT 1,
    title          VARCHAR(255) NOT NULL,
    pass_threshold INT          NOT NULL,                     -- same unit as exam_attempts.score
    max_score      INT          NOT NULL,                     -- number of questions; set at import, never edited
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_exams_lesson_version (lesson_id, version),
    CONSTRAINT fk_exams_lesson FOREIGN KEY (lesson_id) REFERENCES lessons (id) ON DELETE RESTRICT
);

CREATE TABLE questions (
    id      BIGINT UNSIGNED PRIMARY KEY  NOT NULL AUTO_INCREMENT,
    exam_id BIGINT UNSIGNED NOT NULL,
    prompt  TEXT         NOT NULL,
    CONSTRAINT fk_questions_exam FOREIGN KEY (exam_id) REFERENCES exams (id) ON DELETE CASCADE
);

CREATE TABLE choices (
    id          BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    question_id BIGINT UNSIGNED NOT NULL,
    label      TEXT         NOT NULL,
    is_correct  BOOLEAN      NOT NULL,
    CONSTRAINT fk_choices_question FOREIGN KEY (question_id) REFERENCES questions (id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- Student results
-- score and passed are a snapshot taken at submission time, so later
-- changes (new exam version, threshold change) never rewrite history.
-- ---------------------------------------------------------------------

CREATE TABLE exam_attempts (
    id           BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    user_id      BIGINT UNSIGNED NOT NULL,
    exam_id      BIGINT UNSIGNED NOT NULL,                       -- exact version taken
    score        DECIMAL(5, 1)      NOT NULL,
    passed       BOOLEAN      NOT NULL,
    submitted_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_exam_attempts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_exam_attempts_exam FOREIGN KEY (exam_id) REFERENCES exams (id) ON DELETE RESTRICT
);

-- What the student ticked in one attempt (one row per ticked choice).
-- The right answers stay in choices.is_correct: nothing is copied.
-- Attempts made before this table existed have no rows here.
CREATE TABLE exam_attempt_answers (
    exam_attempt_id BIGINT UNSIGNED NOT NULL,
    choice_id       BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (exam_attempt_id, choice_id),
    CONSTRAINT fk_attempt_answers_attempt FOREIGN KEY (exam_attempt_id) REFERENCES exam_attempts (id) ON DELETE CASCADE,
    CONSTRAINT fk_attempt_answers_choice  FOREIGN KEY (choice_id)       REFERENCES choices (id)       ON DELETE RESTRICT
);

-- A student marked a lesson WITHOUT exam as read ("mark as read").
-- A lesson with an exam is done when its exam is passed, it never gets a row here.
-- One row per (student, lesson): the first read counts, marking again changes nothing.
CREATE TABLE lesson_reads (
    user_id   BIGINT UNSIGNED NOT NULL,
    lesson_id BIGINT UNSIGNED NOT NULL,
    read_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, lesson_id),
    CONSTRAINT fk_lesson_reads_user   FOREIGN KEY (user_id)   REFERENCES users (id)   ON DELETE RESTRICT,
    CONSTRAINT fk_lesson_reads_lesson FOREIGN KEY (lesson_id) REFERENCES lessons (id) ON DELETE RESTRICT
);

-- ---------------------------------------------------------------------
-- refresh token
-- stored for a longer period of time than access token
-- need to be rotated regularily.
-- Deleted user should have their token revoked and unable to refresh them
-- ---------------------------------------------------------------------

CREATE TABLE refresh_tokens (
    id         BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    user_id    BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64)     NOT NULL,   -- SHA-256 hex
    expires_at DATETIME     NOT NULL,   -- UTC, like your other datetimes
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_refresh_tokens_hash (token_hash),
    CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- One-time links to choose a password (invite after the import, or reset).
-- SEPARATE from refresh_tokens on purpose: /api/auth/refresh must never accept one of these,
-- or an invite link would open a session without any password.
CREATE TABLE password_tokens (
    id         BIGINT UNSIGNED PRIMARY KEY NOT NULL AUTO_INCREMENT,
    user_id    BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64)     NOT NULL,   -- SHA-256 hex: the raw token is only in the email
    purpose    VARCHAR(20)  NOT NULL,   -- 'invite' | 'reset', validated in code
    expires_at DATETIME     NOT NULL,   -- UTC
    used_at    DATETIME     NULL,       -- NULL = still usable (single use)
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_password_tokens_hash (token_hash),
    CONSTRAINT fk_password_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

