import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "../server/routers";
import { createWorkerRequestContext, setWorkerAuthConfig } from "../server/_core/workerContext";
import { d1Execute, d1Query, getR2Object, putR2Object, setWorkerBindings } from "../server/cloudflare";
import { setStripeRuntimeConfig } from "../server/stripe";
import { handleWorkerScheduled, handleWorkerStripeWebhook } from "./runtimeHandlers";
import { handleWorkerOAuthCallback } from "./auth";
import { handleLocalAuth } from "./localAuth";

export type Env = {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PLUS_MONTHLY_PRICE_ID?: string;
  STRIPE_PLUS_YEARLY_PRICE_ID?: string;
  VITE_APP_ID?: string;
  OAUTH_SERVER_URL?: string;
  JWT_SECRET?: string;
};

function configure(bindings: Env) {
  setWorkerBindings(bindings);
  setWorkerAuthConfig({ cookieSecret: bindings.JWT_SECRET });
  setStripeRuntimeConfig({ secretKey: bindings.STRIPE_SECRET_KEY, webhookSecret: bindings.STRIPE_WEBHOOK_SECRET, monthlyPriceId: bindings.STRIPE_PLUS_MONTHLY_PRICE_ID, yearlyPriceId: bindings.STRIPE_PLUS_YEARLY_PRICE_ID });
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

async function handleMediaUpload(request: Request) {
  const context = await createWorkerRequestContext(request, {});
  if (!context.user) return json({ error: "Unauthorized" }, 401);
  const contentType = request.headers.get("content-type") ?? "";
  const body = new Uint8Array(await request.arrayBuffer());
  if (!/^image\/(jpeg|png|webp)$/.test(contentType) || body.length === 0) return json({ error: "invalid image" }, 400);
  const profile = (await d1Query<{ plan: "free" | "plus" }>("SELECT plan FROM app_profiles WHERE user_id = ? LIMIT 1", [context.user.id]))[0] ?? { plan: "free" as const };
  const maxFiles = profile.plan === "plus" ? 30 : 3;
  const maxBytes = profile.plan === "plus" ? 250 * 1024 * 1024 : 10 * 1024 * 1024;
  const count = Number((await d1Query<{ count: number }>("SELECT COUNT(*) AS count FROM media_assets WHERE user_id = ?", [context.user.id]))[0]?.count ?? 0);
  const usedBytes = Number((await d1Query<{ total: number | null }>("SELECT COALESCE(SUM(bytes), 0) AS total FROM media_assets WHERE user_id = ?", [context.user.id]))[0]?.total ?? 0);
  if (count >= maxFiles) return json({ error: "MEDIA_COUNT_LIMIT", limit: maxFiles }, 413);
  if (usedBytes + body.length > maxBytes) return json({ error: "MEDIA_SIZE_LIMIT", limit: maxBytes }, 413);
  const extension = contentType === "image/png" ? "png" : contentType === "image/jpeg" ? "jpg" : "webp";
  const key = `users/${context.user.id}/oshi/${crypto.randomUUID()}.${extension}`;
  await putR2Object(key, body, contentType);
  await d1Execute("INSERT INTO media_assets (user_id, object_key, mime_type, bytes) VALUES (?, ?, ?, ?)", [context.user.id, key, contentType, body.length]);
  return json({ key, url: `/api/media/${encodeURIComponent(key)}` });
}

async function handleMediaGet(request: Request, key: string) {
  const context = await createWorkerRequestContext(request, {});
  if (!context.user) return json({ error: "Unauthorized" }, 401);
  const owned = await d1Query<{ object_key: string; mime_type: string }>("SELECT object_key, mime_type FROM media_assets WHERE user_id = ? AND object_key = ? LIMIT 1", [context.user.id, key]);
  if (!owned[0]) return new Response(null, { status: 404 });
  const object = await getR2Object(key);
  if (!object.Body) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await object.Body.transformToByteArray()), { headers: { "content-type": owned[0].mime_type, "cache-control": "private, max-age=3600" } });
}

export default {
  async fetch(request: Request, bindings: Env) {
    configure(bindings);
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") return json({ ok: true, runtime: "cloudflare-workers" });
    if (url.pathname === "/api/oauth/callback" && request.method === "GET") return handleWorkerOAuthCallback(request, { DB: bindings.DB, appId: bindings.VITE_APP_ID, oauthServerUrl: bindings.OAUTH_SERVER_URL, cookieSecret: bindings.JWT_SECRET });
    if (url.pathname.startsWith("/api/auth/")) return handleLocalAuth(request, { DB: bindings.DB, cookieSecret: bindings.JWT_SECRET, appId: bindings.VITE_APP_ID });
    if (url.pathname === "/api/stripe/webhook" && request.method === "POST") {
      const signature = request.headers.get("stripe-signature");
      if (!signature) return json({ error: "missing signature" }, 400);
      try { return json(await handleWorkerStripeWebhook(new Uint8Array(await request.arrayBuffer()), signature)); } catch (error) { return json({ error: error instanceof Error ? error.message : "webhook failed" }, 400); }
    }
    if (url.pathname === "/api/media/upload" && request.method === "POST") return handleMediaUpload(request);
    if (url.pathname.startsWith("/api/media/") && request.method === "GET") return handleMediaGet(request, decodeURIComponent(url.pathname.slice("/api/media/".length)));
    if (url.pathname.startsWith("/api/trpc/")) return fetchRequestHandler({ endpoint: "/api/trpc", req: request, router: appRouter, createContext: ({ req }) => createWorkerRequestContext(req, {}) });
    const isSpaRoute = request.method === "GET" || request.method === "HEAD";
    const isStaticAsset = url.pathname.startsWith("/assets/") || url.pathname.includes(".");
    if (isSpaRoute && !isStaticAsset) return bindings.ASSETS.fetch(new Request(new URL("/", request.url), request));
    return bindings.ASSETS.fetch(request);
  },
  async scheduled(_controller: ScheduledController, bindings: Env) {
    configure(bindings);
    await handleWorkerScheduled(bindings.DB);
  },
};
