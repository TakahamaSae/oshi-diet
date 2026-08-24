import type { Express, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { users, type User } from "../drizzle/schema";
import { getDb } from "./db";
import { sdk } from "./_core/sdk";
import { hashPassword, verifyPassword } from "../worker/localAuth";

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const attempts = new Map<string, { count: number; resetAt: number }>();

type PublicUser = Pick<User, "id" | "name" | "email" | "role">;

function publicUser(user: User): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function parseCredentials(body: unknown) {
  const input = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "メールアドレスを正しく入力してください。" } as const;
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) return { error: `パスワードは${PASSWORD_MIN_LENGTH}〜${PASSWORD_MAX_LENGTH}文字で入力してください。` } as const;
  return { email, password } as const;
}

function sameOrigin(req: Request) {
  const origin = req.get("origin");
  if (!origin) return true;
  const forwardedProto = String(req.headers["x-forwarded-proto"] ?? req.protocol).split(",")[0].trim();
  return origin === `${forwardedProto}://${req.get("host")}`;
}

function isSecure(req: Request) {
  const forwarded = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim();
  return req.protocol === "https" || forwarded === "https";
}

function setSessionCookie(req: Request, res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure(req),
    sameSite: "lax",
    path: "/",
    maxAge: ONE_YEAR_MS,
  });
}

function clearSessionCookie(req: Request, res: Response) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: isSecure(req), sameSite: "lax", path: "/" });
}

function attemptKey(req: Request, email: string) {
  const ip = req.headers["cf-connecting-ip"] || req.ip || "unknown";
  return `${String(ip)}:${email}`;
}

function allowedAttempt(key: string) {
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) {
    attempts.set(key, { count: 0, resetAt: now + 15 * 60_000 });
    return true;
  }
  return current.count < 8;
}

function failedAttempt(key: string) {
  const current = attempts.get(key) ?? { count: 0, resetAt: Date.now() + 15 * 60_000 };
  current.count += 1;
  attempts.set(key, current);
}

export function registerLocalAuthRoutes(app: Express) {
  app.post("/api/auth/logout", (_req, res) => {
    clearSessionCookie(_req, res);
    res.setHeader("cache-control", "no-store");
    res.json({ ok: true });
  });

  app.post("/api/auth/register", async (req, res) => {
    if (!sameOrigin(req)) return res.status(403).json({ error: "不正なリクエストです。" });
    const credentials = parseCredentials(req.body);
    if ("error" in credentials) return res.status(400).json({ error: credentials.error });
    const db = await getDb();
    if (!db) return res.status(503).json({ error: "AUTH_DATABASE_UNAVAILABLE" });
    const existing = (await db.select().from(users).where(eq(users.email, credentials.email)).limit(1))[0];
    if (existing) return res.status(409).json({ error: "このメールアドレスはすでに登録されています。ログインしてください。" });
    const password = await hashPassword(credentials.password);
    const openId = `local:${crypto.randomUUID()}`;
    const displayName = credentials.email.split("@")[0].slice(0, 40) || "Fan";
    await db.insert(users).values({ openId, name: displayName, email: credentials.email, loginMethod: "password", passwordHash: password.passwordHash, passwordSalt: password.passwordSalt });
    const user = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
    if (!user[0]) return res.status(500).json({ error: "登録を完了できませんでした。" });
    const token = await sdk.createSessionToken(user[0].openId, { name: user[0].name ?? displayName, expiresInMs: ONE_YEAR_MS });
    setSessionCookie(req, res, token);
    res.setHeader("cache-control", "no-store");
    return res.status(201).json({ user: publicUser(user[0]) });
  });

  app.post("/api/auth/login", async (req, res) => {
    if (!sameOrigin(req)) return res.status(403).json({ error: "不正なリクエストです。" });
    const credentials = parseCredentials(req.body);
    if ("error" in credentials) return res.status(400).json({ error: credentials.error });
    const key = attemptKey(req, credentials.email);
    if (!allowedAttempt(key)) return res.status(429).json({ error: "試行回数が多いため、15分後にもう一度お試しください。" });
    const db = await getDb();
    if (!db) return res.status(503).json({ error: "AUTH_DATABASE_UNAVAILABLE" });
    const user = (await db.select().from(users).where(eq(users.email, credentials.email)).limit(1))[0];
    const valid = Boolean(user?.passwordHash && user.passwordSalt && await verifyPassword(credentials.password, user.passwordHash, user.passwordSalt));
    if (!user || !valid) {
      failedAttempt(key);
      return res.status(401).json({ error: "メールアドレスまたはパスワードが違います。" });
    }
    await db.update(users).set({ lastSignedIn: new Date(), updatedAt: new Date(), loginMethod: "password" }).where(eq(users.id, user.id));
    const token = await sdk.createSessionToken(user.openId, { name: user.name ?? "Fan", expiresInMs: ONE_YEAR_MS });
    setSessionCookie(req, res, token);
    res.setHeader("cache-control", "no-store");
    return res.json({ user: publicUser(user) });
  });
}
