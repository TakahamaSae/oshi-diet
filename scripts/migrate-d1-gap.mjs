const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!accountId || !databaseId || !token) throw new Error("Missing Cloudflare D1 environment");
const statements = [
  "ALTER TABLE declarations ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'",
  "CREATE TABLE IF NOT EXISTS reward_goals (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, title TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0, required_progress INTEGER NOT NULL DEFAULT 100, unlocked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE INDEX IF NOT EXISTS idx_reward_goals_user ON reward_goals(user_id)",
  "CREATE TABLE IF NOT EXISTS training_checklists (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, mode TEXT NOT NULL DEFAULT 'standing_travel', item TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE INDEX IF NOT EXISTS idx_training_checklists_user ON training_checklists(user_id)",
];
for (const sql of statements) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql }),
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) {
    const message = JSON.stringify(payload);
    if (sql.startsWith("ALTER TABLE") && message.includes("duplicate column")) continue;
    throw new Error(`D1 migration failed for ${sql}: ${message}`);
  }
}
console.log("D1 gap schema applied");
