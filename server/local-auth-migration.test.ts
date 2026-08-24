import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(resolve(import.meta.dirname, "d1-migration-local-auth-existing.sql"), "utf8");

describe("existing local auth migration", () => {
  it("does not alter existing password columns and is safe to rerun", () => {
    expect(migration.replace(/^--.*$/gm, "")).not.toContain("ALTER TABLE");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS auth_attempts");
    expect(migration).toContain("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email");
  });
});
