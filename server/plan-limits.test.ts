import { describe, expect, it } from "vitest";
import { planLimits } from "./routers";

describe("plan limits", () => {
  it("keeps the free plan intentionally bounded", () => {
    expect(planLimits.free.events).toBe(1);
    expect(planLimits.free.songs).toBe(3);
    expect(planLimits.free.media).toBe(3);
    expect(planLimits.free.healthDays).toBe(90);
    expect(planLimits.free.declarationsPerMonth).toBe(3);
  });

  it("gives Plus a larger but still protected quota", () => {
    expect(planLimits.plus.events).toBeGreaterThan(planLimits.free.events);
    expect(planLimits.plus.songs).toBeGreaterThan(planLimits.free.songs);
    expect(planLimits.plus.mediaBytes).toBe(250 * 1024 * 1024);
    expect(planLimits.plus.healthDays).toBe(3650);
  });
});
