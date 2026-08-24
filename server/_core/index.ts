import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { sdk } from "./sdk";
import { getR2Object, putR2Object, d1Execute, d1Query } from "../cloudflare-node";
import { handleStripeWebhook } from "../stripe";
import { registerLocalAuthRoutes } from "../localAuth";
import sharp from "sharp";
import { randomUUID } from "node:crypto";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);

  app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    try {
      const signature = req.headers["stripe-signature"];
      if (typeof signature !== "string") return res.status(400).json({ error: "missing signature" });
      const result = await handleStripeWebhook(req.body as Buffer, signature);
      return res.json(result);
    } catch (error) {
      console.error("[Stripe Webhook]", error);
      return res.status(400).json({ error: error instanceof Error ? error.message : "webhook failed" });
    }
  });

  app.post("/api/media/upload", express.raw({ type: "image/*", limit: "12mb" }), async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? []);
      if (!body.length) return res.status(400).json({ error: "empty file" });
      const profile = (await d1Query<{ plan: "free" | "plus" }>("SELECT plan FROM app_profiles WHERE user_id = ? LIMIT 1", [user.id]))[0] ?? { plan: "free" as const };
      const maxBytes = profile.plan === "plus" ? 250 * 1024 * 1024 : 10 * 1024 * 1024;
      const maxFiles = profile.plan === "plus" ? 30 : 3;
      const count = (await d1Query<{ count: number }>("SELECT COUNT(*) AS count FROM media_assets WHERE user_id = ?", [user.id]))[0]?.count ?? 0;
      const usedBytes = (await d1Query<{ total: number | null }>("SELECT COALESCE(SUM(bytes), 0) AS total FROM media_assets WHERE user_id = ?", [user.id]))[0]?.total ?? 0;
      if (Number(count) >= maxFiles) return res.status(413).json({ error: "MEDIA_COUNT_LIMIT", limit: maxFiles });
      if (body.length > 12 * 1024 * 1024) return res.status(413).json({ error: "MEDIA_FILE_SIZE_LIMIT", limit: 12 * 1024 * 1024 });
      if (Number(usedBytes) + body.length > maxBytes) return res.status(413).json({ error: "MEDIA_SIZE_LIMIT", limit: maxBytes });
      const transformed = await sharp(body).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
      const key = `users/${user.id}/oshi/${randomUUID()}.webp`;
      await putR2Object(key, transformed, "image/webp");
      await d1Execute("INSERT INTO media_assets (user_id, object_key, mime_type, bytes) VALUES (?, ?, ?, ?)", [user.id, key, "image/webp", transformed.length]);
      return res.json({ key, url: `/api/media/${encodeURIComponent(key)}` });
    } catch (error) {
      console.error("[R2 Upload]", error);
      return res.status(400).json({ error: error instanceof Error ? error.message : "upload failed" });
    }
  });

  app.get("/api/media/*", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      const key = String((req.params as Record<string, string | undefined>)["0"] ?? "");
      const owned = await d1Query<{ object_key: string; mime_type: string }>("SELECT object_key, mime_type FROM media_assets WHERE user_id = ? AND object_key = ? LIMIT 1", [user.id, key]);
      if (!owned[0]) return res.status(404).end();
      const object = await getR2Object(key);
      if (!object.Body) return res.status(404).end();
      const bytes = await object.Body.transformToByteArray();
      res.type(owned[0].mime_type).send(Buffer.from(bytes));
    } catch (error) {
      console.error("[R2 Read]", error);
      return res.status(404).end();
    }
  });

  app.post("/api/scheduled/daily-cheer", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (!user.isCron || !user.taskUid) return res.status(403).json({ error: "cron-only" });
      const settings = await d1Query<{ user_id: number; enabled: number; rest_day: number }>("SELECT user_id, enabled, rest_day FROM notification_settings WHERE schedule_task_uid = ? LIMIT 1", [user.taskUid]);
      if (!settings[0]) return res.json({ ok: true, skipped: "orphan" });
      if (!settings[0].enabled || settings[0].rest_day) return res.json({ ok: true, skipped: "disabled-or-rest-day" });
      const event = await d1Query<{ event_date: string }>("SELECT event_date FROM events WHERE user_id = ? AND event_date >= date('now') ORDER BY event_date ASC LIMIT 1", [settings[0].user_id]);
      const days = event[0] ? Math.max(0, Math.ceil((new Date(`${event[0].event_date}T23:59:59`).getTime() - Date.now()) / 86400000)) : null;
      const body = days === null ? "今日も自分を大切に。推し活の準備は、休むことからでも大丈夫。" : `あと${days}日、推しに会うために今日も一歩。`;
      await d1Execute("INSERT INTO notifications (user_id, kind, body) VALUES (?, 'daily_cheer', ?)", [settings[0].user_id, body]);
      return res.json({ ok: true, userId: settings[0].user_id });
    } catch (error) {
      console.error("[Scheduled daily cheer]", error);
      return res.status(500).json({ error: error instanceof Error ? error.message : "scheduled notification failed" });
    }
  });

  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerLocalAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
