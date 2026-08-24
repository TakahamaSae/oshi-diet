import { encodeOAuthState, OAUTH_STATE_COOKIE, COOKIE_NAME } from "@shared/const";
import { describe, expect, it, vi } from "vitest";
import { handleWorkerOAuthCallback } from "./auth";

describe("Worker OAuth callback", () => {
  it("rejects a callback without the matching nonce cookie", async () => {
    const request = new Request(`https://oshi-diet-app.workers.dev/api/oauth/callback?code=code&state=${encodeURIComponent(encodeOAuthState({ redirectUri: "https://oshi-diet-app.workers.dev/", nonce: "expected" }))}`);
    const response = await handleWorkerOAuthCallback(request, { DB: {} as D1Database, appId: "app", oauthServerUrl: "https://api.manus.im", cookieSecret: "secret" });
    expect(response.status).toBe(403);
  });

  it("exchanges the code, upserts the user and sets a session cookie", async () => {
    const nonce = "nonce-123";
    const state = encodeOAuthState({ redirectUri: "https://oshi-diet-app.workers.dev/", nonce });
    const request = new Request(`https://oshi-diet-app.workers.dev/api/oauth/callback?code=code-123&state=${encodeURIComponent(state)}`, {
      headers: { cookie: `${OAUTH_STATE_COOKIE}=${nonce}` },
    });
    const prepare = vi.fn((sql: string) => {
      if (sql.startsWith("SELECT")) return { bind: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })) };
      return { bind: vi.fn(() => ({ run: vi.fn().mockResolvedValue({ success: true }) })) };
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.grantType === "authorization_code") return new Response(JSON.stringify({ accessToken: "access-token" }), { status: 200 });
      return new Response(JSON.stringify({ openId: "open-1", name: "Fan", email: "fan@example.com", platform: "email" }), { status: 200 });
    });

    const response = await handleWorkerOAuthCallback(request, {
      DB: { prepare } as unknown as D1Database,
      appId: "app",
      oauthServerUrl: "https://api.manus.im",
      cookieSecret: "secret-value-that-is-long-enough",
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://oshi-diet-app.workers.dev/");
    expect(response.headers.get("set-cookie")).toContain(`${COOKIE_NAME}=`);
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fetchMock.mockRestore();
  });
});
