import sqlite3
from pathlib import Path

migration = Path(__file__).parents[1] / "server" / "d1-migration-local-auth-existing.sql"
connection = sqlite3.connect(":memory:")
connection.executescript("""
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  openId TEXT NOT NULL UNIQUE,
  name TEXT,
  email TEXT,
  passwordHash TEXT,
  passwordSalt TEXT
);
""")
connection.executescript(migration.read_text(encoding="utf-8"))
connection.executescript(migration.read_text(encoding="utf-8"))

table = connection.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'auth_attempts'").fetchone()
index = connection.execute("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_users_email'").fetchone()
assert table == ("auth_attempts",)
assert index == ("idx_users_email",)
print("local-auth-existing migration applied twice successfully")
