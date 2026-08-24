import { SignJWT, jwtVerify } from "jose";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

export const LOCAL_AUTH_PATHS = {
  register: "/api/auth/register",
  login: "/api/auth/login",
  logout: "/api/auth/logout",
} as const;

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const MAX_ATTEMPTS = 8;
const ATTEMPT_WINDOW_SECONDS = 15 * 60;

type LocalAuthEnv = {
  DB: D1Database;
  cookieSecret?: string;
  appId?: string;
};

type UserRow = {
  id: number;
  openId: string;
  name: string | null;
  email: string | null;
  role: "user" | "admin";
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function base64UrlEncode(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(normalized);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isValidEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateCredentials(body: unknown) {
  const input = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  if (!isValidEmail(email)) return { error: "メールアドレスを正しく入力してください。" } as const;
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return { error: `パスワードは${PASSWORD_MIN_LENGTH}〜${PASSWORD_MAX_LENGTH}文字で入力してください。` } as const;
  }
  return { email, password } as const;
}

async function derivePasswordHash(password: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: new Uint8Array(salt).buffer as ArrayBuffer, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derivePasswordHash(password, salt);
  return { passwordHash: base64UrlEncode(hash), passwordSalt: base64UrlEncode(salt) };
}

export async function verifyPassword(password: string, encodedHash: string, encodedSalt: string) {
  try {
    const expected = base64UrlDecode(encodedHash);
    const actual = await derivePasswordHash(password, base64UrlDecode(encodedSalt));
    if (expected.length !== actual.length) return false;
    let difference = 0;
    for (let index = 0; index < expected.length; index += 1) difference |= expected[index] ^ actual[index];
    return difference === 0;
  } catch {
    return false;
  }
}

function parseCookies(header: string | null) {
  const cookies: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

function cookieValue(token: string, request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${Math.floor(ONE_YEAR_MS / 1000)}; HttpOnly; SameSite=Lax${secure}`;
}

function clearedCookie(request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`;
}

async function createSession(user: UserRow, secret: string, appId = "local-auth") {
  return new SignJWT({ openId: user.openId, appId, name: user.name ?? "", authMethod: "password" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(Math.floor((Date.now() + ONE_YEAR_MS) / 1000))
    .sign(new TextEncoder().encode(secret));
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

function requestIp(request: Request) {
  return request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

async function canAttempt(db: D1Database, email: string, ip: string) {
  const cutoff = Math.floor(Date.now() / 1000) - ATTEMPT_WINDOW_SECONDS;
  await db.prepare("DELETE FROM auth_attempts WHERE attemptedAt < ?").bind(cutoff).run();
  const row = await db.prepare("SELECT COUNT(*) AS count FROM auth_attempts WHERE attemptedAt >= ? AND (email = ? OR ip = ?)").bind(cutoff, email, ip).first<{ count: number | string }>();
  return Number(row?.count ?? 0) < MAX_ATTEMPTS;
}

async function recordFailedAttempt(db: D1Database, email: string, ip: string) {
  await db.prepare("INSERT INTO auth_attempts (email, ip, attemptedAt) VALUES (?, ?, ?)").bind(email, ip, Math.floor(Date.now() / 1000)).run();
}

async function readJson(request: Request) {
  try {
    return await request.json() as unknown;
  } catch {
    return null;
  }
}

function userResponse(user: UserRow) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function authenticateLocalRequest(request: Request, env: LocalAuthEnv): Promise<UserRow | null> {
  if (!env.cookieSecret) return null;
  const token = parseCookies(request.headers.get("cookie"))[COOKIE_NAME];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.cookieSecret), { algorithms: ["HS256"] });
    const openId = typeof payload.openId === "string" ? payload.openId : "";
    if (!openId) return null;
    return await env.DB.prepare("SELECT id, openId, name, email, role FROM users WHERE openId = ? LIMIT 1").bind(openId).first<UserRow>() ?? null;
  } catch {
    return null;
  }
}

export async function handleLocalAuth(request: Request, env: LocalAuthEnv) {
  if (!sameOrigin(request)) return json({ error: "不正なリクエストです。" }, 403);
  if (!env.cookieSecret) return json({ error: "AUTH_NOT_CONFIGURED" }, 500);

  const url = new URL(request.url);
  if (url.pathname === LOCAL_AUTH_PATHS.logout && request.method === "POST") {
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "set-cookie": clearedCookie(request) } });
  }
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);

  const credentials = validateCredentials(await readJson(request));
  if ("error" in credentials) return json({ error: credentials.error }, 400);
  const ip = requestIp(request);

  if (url.pathname === LOCAL_AUTH_PATHS.register) {
    const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ? LIMIT 1").bind(credentials.email).first<{ id: number }>();
    if (existing) return json({ error: "このメールアドレスはすでに登録されています。ログインしてください。" }, 409);
    const password = await hashPassword(credentials.password);
    const openId = `local:${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const result = await env.DB.prepare("INSERT INTO users (openId, name, email, loginMethod, passwordHash, passwordSalt, role, createdAt, updatedAt, lastSignedIn) VALUES (?, ?, ?, 'password', ?, ?, 'user', ?, ?, ?)")
      .bind(openId, credentials.email.split("@")[0].slice(0, 40) || "Fan", credentials.email, password.passwordHash, password.passwordSalt, now, now, now)
      .run();
    const user = await env.DB.prepare("SELECT id, openId, name, email, role FROM users WHERE openId = ? LIMIT 1").bind(openId).first<UserRow>();
    if (!user) return json({ error: "登録を完了できませんでした。" }, 500);
    const token = await createSession(user, env.cookieSecret, env.appId);
    return new Response(JSON.stringify({ user: userResponse(user) }), { status: 201, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "set-cookie": cookieValue(token, request) } });
  }

  if (url.pathname === LOCAL_AUTH_PATHS.login) {
    if (!(await canAttempt(env.DB, credentials.email, ip))) return json({ error: "試行回数が多いため、15分後にもう一度お試しください。" }, 429);
    const user = await env.DB.prepare("SELECT id, openId, name, email, role, passwordHash, passwordSalt FROM users WHERE email = ? LIMIT 1").bind(credentials.email).first<UserRow & { passwordHash?: string | null; passwordSalt?: string | null }>();
    const valid = Boolean(user?.passwordHash && user?.passwordSalt && await verifyPassword(credentials.password, user.passwordHash, user.passwordSalt));
    if (!user || !valid) {
      await recordFailedAttempt(env.DB, credentials.email, ip);
      return json({ error: "メールアドレスまたはパスワードが違います。" }, 401);
    }
    await env.DB.prepare("UPDATE users SET lastSignedIn = ?, updatedAt = ?, loginMethod = 'password' WHERE id = ?").bind(new Date().toISOString(), new Date().toISOString(), user.id).run();
    const token = await createSession(user, env.cookieSecret, env.appId);
    return new Response(JSON.stringify({ user: userResponse(user) }), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "set-cookie": cookieValue(token, request) } });
  }

  return json({ error: "not found" }, 404);
}
