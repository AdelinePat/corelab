-- Fake admin for testing purposes, password is "12345678"
INSERT INTO users (lastname, firstname, email, password_hash, role, password_changed_at)
VALUES ('Admin', 'CoreLab', 'admin.test@email.com', '$argon2id$v=19$m=65536,p=4,t=3$6l3NNzAoVYppdl4f6nZ/FA$ghX0bQ+sIGlbfdtiXdpPmp4d4CNwL3IHbBl+JOenWG8', 'admin', NOW());