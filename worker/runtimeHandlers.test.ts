import { describe, expect, it } from "vitest";
import { handleProtectedSmoke, handleWorkerScheduled } from "./runtimeHandlers";

describe("Cloudflare Worker runtime handlers", () => {
  it("rejects an unauthenticated protected request", async () => {
    const response = await handleProtectedSmoke(new Request("https://example.com/api/protected"), async () => null);
    expect(response.status).toBe(401);
  });

  it("returns the authenticated user id for a protected request", async () => {
    const response = await handleProtectedSmoke(new Request("https://example.com/api/protected", { headers: { cookie: "session=ok" } }), async (req) => ({ id: 9, cookie: req.get("cookie") }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, userId: 9 });
  });

  it("runs the scheduled handler against a D1-compatible database", async () => {
    const sql: string[] = [];
    const db = { prepare(statement: string) { sql.push(statement); return { bind(...params: unknown[]) { return { async all<T>() { if (statement.includes("notification_settings")) return { results: [{ user_id: 1, rest_day: 0 }] as T[] }; return { results: [{ event_date: "2099-01-02" }] as T[] }; }, async run() { return { params }; } }; } }; } };
    const result = await handleWorkerScheduled(db, new Date("2099-01-01T00:00:00Z").getTime());
    expect(result.processed).toBe(1);
    expect(sql.some((statement) => statement.includes("INSERT INTO notifications"))).toBe(true);
  });
});
