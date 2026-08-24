import { describe, expect, it } from "vitest";
import { createWorkerRequestContext, toExpressRequest } from "./workerContext";

describe("worker context", () => {
  it("maps a Fetch Request and authenticates a protected request", async () => {
    const request = new Request("https://example.com/api/trpc/app.bootstrap?batch=1", { headers: { cookie: "app_session_id=test-session" } });
    const mapped = toExpressRequest(request);
    expect(mapped.path).toBe("/api/trpc/app.bootstrap");
    expect(mapped.get("cookie")).toBe("app_session_id=test-session");
    const context = await createWorkerRequestContext(request, {}, async (req) => ({ id: 42, openId: "worker-user", role: "user", name: "Worker User", email: null, loginMethod: "cookie", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date(), seenCookie: req.get("cookie") } as any));
    expect(context.user?.id).toBe(42);
    expect((context.user as any).seenCookie).toContain("test-session");
  });
});
