-- Fake admin and student for testing purposes, password is "CoreLab-Test-2026!"
INSERT INTO users (lastname, firstname, email, password_hash, role, password_changed_at)
VALUES ('Admin', 'CoreLab', 'admin.test@email.com', '$argon2id$v=19$m=65536,p=4,t=3$QBEruN2RHvOR0rdCuiH5Dw$2OBQ/UKLDDVcmaEfexSi7p3PfeueByYOPSKh9+ZpRFA', 'admin', NOW());

INSERT INTO users (lastname, firstname, email, password_hash, role, password_changed_at)
VALUES ('Student', 'CoreLab', 'student.test@email.com', '$argon2id$v=19$m=65536,p=4,t=3$QBEruN2RHvOR0rdCuiH5Dw$2OBQ/UKLDDVcmaEfexSi7p3PfeueByYOPSKh9+ZpRFA', 'student', NOW());
SELECT * FROM users;