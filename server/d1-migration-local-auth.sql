-- Independent email/password authentication migration for Cloudflare D1.
-- Apply once after server/d1-migration-worker-auth.sql when users already exists.
-- Existing rows are preserved; password fields remain NULL for legacy Manus users.
-- For a new database, run server/d1-migration-worker-auth.sql first, then this file.
ALTER TABLE users ADD COLUMN passwordHash TEXT;
ALTER TABLE users ADD COLUMN passwordSalt TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL;
CREATE TABLE IF NOT EXISTS auth_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  ip TEXT NOT NULL,
  attemptedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_time ON auth_attempts(attemptedAt);
