import { describe, expect, it } from "vitest";
import { handleLocalAuth, hashPassword, verifyPassword } from "./localAuth";

type FakeUser = { id: number; openId: string; name: string | null; email: string | null; role: "user" | "admin"; passwordHash: string | null; passwordSalt: string | null; loginMethod: string | null };

type FakeState = { users: FakeUser[]; attempts: Array<{ email: string; ip: string; attemptedAt: number }> };

function createFakeDb() {
  const state: FakeState = { users: [], attempts: [] };
  const db = {
    prepare(sql: string) {
      let params: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          params = values;
          return statement;
        },
        async first<T>() {
          if (sql.includes("SELECT id FROM users WHERE email")) return state.users.find(user => user.email === params[0]) as T | undefined;
          if (sql.includes("SELECT id, openId, name, email, role, passwordHash")) return state.users.find(user => user.email === params[0]) as T | undefined;
          if (sql.includes("SELECT id, openId, name, email, role FROM users WHERE openId")) return state.users.find(user => user.openId === params[0]) as T | undefined;
          if (sql.includes("COUNT(*) AS count")) return { count: state.attempts.filter(attempt => attempt.attemptedAt >= Number(params[0]) && (attempt.email === params[1] || attempt.ip === params[2])).length } as T;
          return undefined;
        },
        async run() {
          if (sql.startsWith("INSERT INTO users")) {
            const [openId, name, email, passwordHash, passwordSalt] = params as [string, string, string, string, string];
            state.users.push({ id: state.users.length + 1, openId, name, email, role: "user", passwordHash, passwordSalt, loginMethod: "password" });
          }
          if (sql.startsWith("INSERT INTO auth_attempts")) {
            const [email, ip, attemptedAt] = params as [string, string, number];
            state.attempts.push({ email, ip, attemptedAt });
          }
          if (sql.startsWith("UPDATE users SET lastSignedIn")) {
            const user = state.users.find(candidate => candidate.id === params[2]);
            if (user) user.loginMethod = "password";
          }
          if (sql.startsWith("DELETE FROM auth_attempts")) state.attempts = state.attempts.filter(attempt => attempt.attemptedAt >= Number(params[0]));
          return { success: true };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { db, state };
}

describe("local password authentication", () => {
  it("hashes and verifies the original password without storing it directly", async () => {
    const result = await hashPassword("fan-note-password");
    expect(result.passwordHash).not.toBe("fan-note-password");
    expect(result.passwordSalt).not.toBe("");
    await expect(verifyPassword("fan-note-password", result.passwordHash, result.passwordSalt)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", result.passwordHash, result.passwordSalt)).resolves.toBe(false);
  });

  it("rejects malformed encoded credentials", async () => {
    await expect(verifyPassword("fan-note-password", "bad-hash", "bad-salt")).resolves.toBe(false);
  });

  it("validates credentials and applies a login attempt limit", async () => {
    const { db } = createFakeDb();
    const env = { DB: db, cookieSecret: "test-cookie-secret", appId: "test-app" };
    const invalid = await handleLocalAuth(new Request("https://example.com/api/auth/register", { method: "POST", headers: { origin: "https://example.com", "content-type": "application/json" }, body: JSON.stringify({ email: "not-an-email", password: "short" }) }), env);
    expect(invalid.status).toBe(400);
    for (let index = 0; index < 8; index += 1) {
      const response = await handleLocalAuth(new Request("https://example.com/api/auth/login", { method: "POST", headers: { origin: "https://example.com", "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" }, body: JSON.stringify({ email: "fan@example.com", password: "wrong-password" }) }), env);
      expect(response.status).toBe(401);
    }
    const limited = await handleLocalAuth(new Request("https://example.com/api/auth/login", { method: "POST", headers: { origin: "https://example.com", "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" }, body: JSON.stringify({ email: "fan@example.com", password: "wrong-password" }) }), env);
    expect(limited.status).toBe(429);
  });

  it("registers a user and accepts the same credentials on login", async () => {
    const { db, state } = createFakeDb();
    const env = { DB: db, cookieSecret: "test-cookie-secret", appId: "test-app" };
    const register = await handleLocalAuth(new Request("https://example.com/api/auth/register", { method: "POST", headers: { origin: "https://example.com", "content-type": "application/json" }, body: JSON.stringify({ email: "fan@example.com", password: "password123" }) }), env);
    expect(register.status).toBe(201);
    expect(state.users).toHaveLength(1);
    expect(state.users[0].passwordHash).not.toBe("password123");

    const duplicate = await handleLocalAuth(new Request("https://example.com/api/auth/register", { method: "POST", headers: { origin: "https://example.com", "content-type": "application/json" }, body: JSON.stringify({ email: "fan@example.com", password: "another123" }) }), env);
    expect(duplicate.status).toBe(409);
    expect(state.users).toHaveLength(1);

    const login = await handleLocalAuth(new Request("https://example.com/api/auth/login", { method: "POST", headers: { origin: "https://example.com", "content-type": "application/json" }, body: JSON.stringify({ email: "fan@example.com", password: "password123" }) }), env);
    expect(login.status).toBe(200);
    expect(login.headers.get("set-cookie")).toContain("HttpOnly");
  });
});
