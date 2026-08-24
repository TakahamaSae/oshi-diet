import { describe, expect, it } from "vitest";
import worker from "./index";

function bindings() {
  return {
    DB: {} as D1Database,
    ASSETS: { fetch: async () => new Response("<!DOCTYPE html>", { headers: { "content-type": "text/html" } }) },
    MEDIA_BUCKET: {} as R2Bucket,
    JWT_SECRET: "test-cookie-secret",
    VITE_APP_ID: "test-app",
    OAUTH_SERVER_URL: "https://api.manus.im",
  } as never;
}

describe("Cloudflare Worker local auth routing", () => {
  it("serves the SPA shell for /auth instead of throwing an asset error", async () => {
    const response = await worker.fetch(new Request("https://example.com/auth"), bindings());
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<!DOCTYPE html>");
  });

  it("serves the SPA shell for an unknown client-side route", async () => {
    const response = await worker.fetch(new Request("https://example.com/foo"), bindings());
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<!DOCTYPE html>");
  });

  it("returns JSON for invalid registration instead of SPA HTML", async () => {
    const response = await worker.fetch(new Request("https://example.com/api/auth/register", {
      method: "POST",
      headers: { origin: "https://example.com", "content-type": "application/json" },
      body: JSON.stringify({ email: "not-an-email", password: "short" }),
    }), bindings());

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "メールアドレスを正しく入力してください。" });
  });
});
