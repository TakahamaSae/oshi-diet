-- Cloudflare Worker users table migration.
-- This is the base users table for independent password auth; the legacy Manus callback can also use it.
-- Safe to run once with: pnpm exec wrangler d1 execute <database> --remote --file=server/d1-migration-worker-auth.sql
-- Existing rows are not modified. The table is created only when absent.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  openId TEXT NOT NULL UNIQUE,
  name TEXT,
  email TEXT,
  loginMethod TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lastSignedIn TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_open_id ON users(openId);
