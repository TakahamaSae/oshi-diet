import { describe, expect, it } from "vitest";
import { daysUntil, runDailyCheer } from "./dailyCheer";

describe("Workers daily cheer", () => {
  it("calculates non-negative event days", () => {
    const now = new Date("2026-08-23T00:00:00Z").getTime();
    expect(daysUntil("2026-08-24", now)).toBe(2);
    expect(daysUntil("2026-08-22", now)).toBe(0);
  });

  it("skips rest days and writes an event countdown", async () => {
    const calls: string[] = [];
    const db = {
      prepare(sql: string) {
        calls.push(sql);
        return {
          bind(...params: unknown[]) {
            return {
              async all<T>() {
                if (sql.includes("notification_settings")) return { results: [{ user_id: 7, rest_day: 0 }, { user_id: 8, rest_day: 1 }] as T[] };
                return { results: [{ event_date: "2026-08-24" }] as T[] };
              },
              async run() { return { params }; },
            };
          },
        };
      },
    };
    const result = await runDailyCheer(db, new Date("2026-08-23T00:00:00Z").getTime());
    expect(result.processed).toBe(2);
    expect(calls.some((sql) => sql.includes("INSERT INTO notifications"))).toBe(true);
  });
});
