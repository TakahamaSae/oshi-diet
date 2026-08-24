// server/_core/index.ts
import "dotenv/config";
import express2 from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// shared/const.ts
var COOKIE_NAME = "app_session_id";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";
var OAUTH_STATE_COOKIE = "__Host-oauth_state";
var decodeOAuthState = (state) => {
  let decoded;
  try {
    decoded = atob(state);
  } catch {
    return { redirectUri: "" };
  }
  try {
    const parsed = JSON.parse(decoded);
    if (parsed && typeof parsed.redirectUri === "string") return parsed;
  } catch {
  }
  return { redirectUri: decoded };
};

// server/_core/oauth.ts
import { parse as parseCookieHeader2 } from "cookie";

// server/db.ts
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";

// drizzle/schema.ts
import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";
var users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull()
});

// server/_core/env.ts
var ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? ""
};

// server/db.ts
var _db = null;
async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}
async function upsertUser(user) {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }
  try {
    const values = {
      openId: user.openId
    };
    const updateSet = {};
    const textFields = ["name", "email", "loginMethod"];
    const assignNullable = (field) => {
      const value = user[field];
      if (value === void 0) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== void 0) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== void 0) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }
    if (!values.lastSignedIn) {
      values.lastSignedIn = /* @__PURE__ */ new Date();
    }
    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = /* @__PURE__ */ new Date();
    }
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}
async function getUserByOpenId(openId) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return void 0;
  }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : void 0;
}

// server/_core/cookies.ts
function isSecureRequest(req) {
  if (req.protocol === "https") return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;
  const protoList = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return protoList.some((proto) => proto.trim().toLowerCase() === "https");
}
function getSessionCookieOptions(req) {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: isSecureRequest(req)
  };
}

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";
var isNonEmptyString = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var OAuthService = class {
  constructor(client) {
    this.client = client;
    console.log("[OAuth] Initialized with baseURL:", ENV.oAuthServerUrl);
    if (!ENV.oAuthServerUrl) {
      console.error(
        "[OAuth] ERROR: OAUTH_SERVER_URL is not configured! Set OAUTH_SERVER_URL environment variable."
      );
    }
  }
  decodeState(state) {
    return decodeOAuthState(state).redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(
      EXCHANGE_TOKEN_PATH,
      payload
    );
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(
      GET_USER_INFO_PATH,
      {
        accessToken: token.accessToken
      }
    );
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
    this.oauthService = new OAuthService(this.client);
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(
      platforms.filter((p) => typeof p === "string")
    );
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE"))
      return "microsoft";
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  /**
   * Exchange OAuth authorization code for access token
   * @example
   * const tokenResponse = await sdk.exchangeCodeForToken(code, state);
   */
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  /**
   * Get user information using access token
   * @example
   * const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
   */
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret = ENV.cookieSecret;
    return new TextEncoder().encode(secret);
  }
  /**
   * Create a session token for a Manus user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name } = payload;
      if (!isNonEmptyString(openId) || !isNonEmptyString(appId) || !isNonEmptyString(name)) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }
      return {
        openId,
        appId,
        name
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionToken = cookies.get(COOKIE_NAME);
    if (!sessionToken) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        sessionToken = authHeader.slice(7);
      }
    }
    const session = await this.verifySession(sessionToken);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    if (!user) {
      try {
        const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          lastSignedIn: signedInAt
        });
        user = await getUserByOpenId(userInfo.openId);
      } catch (error) {
        console.error("[Auth] Failed to sync user from OAuth:", error);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await upsertUser({
      openId: user.openId,
      lastSignedIn: signedInAt
    });
    return user;
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -1,
    openId: userInfo.openId,
    name: userInfo.name || "Manus Scheduled Task",
    email: null,
    loginMethod: null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
var sdk = new SDKServer();

// server/_core/oauth.ts
function getQueryParam(req, key) {
  const value = req.query[key];
  return typeof value === "string" ? value : void 0;
}
function registerOAuthRoutes(app) {
  app.get("/api/oauth/callback", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader2(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }
      await upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: /* @__PURE__ */ new Date()
      });
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}

// server/_core/storageProxy.ts
function registerStorageProxy(app) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = req.params[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }
    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/"
      );
      forgeUrl.searchParams.set("path", key);
      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` }
      });
      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }
      const { url } = await forgeResp.json();
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }
      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}

// server/routers.ts
import { z as z2 } from "zod";

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString2 = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(
    "webdevtoken.v1.WebDevService/SendNotification",
    normalizedBase
  ).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString2(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString2(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError2 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/cloudflare.ts
import { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
var accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
var databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
var apiToken = process.env.CLOUDFLARE_API_TOKEN;
var bucket = process.env.CLOUDFLARE_R2_BUCKET;
function requireConfig() {
  if (!accountId || !databaseId || !apiToken || !bucket) {
    throw new Error("Cloudflare D1/R2 environment is not configured");
  }
  return { accountId, databaseId, apiToken, bucket };
}
async function d1Query(sql, params = []) {
  const { accountId: account, databaseId: database, apiToken: token } = requireConfig();
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ sql, params })
    }
  );
  const payload = await response.json();
  if (!response.ok || !payload.success) {
    throw new Error(`Cloudflare D1 query failed: ${response.status}`);
  }
  return payload.result?.[0]?.results ?? [];
}
async function d1Execute(sql, params = []) {
  await d1Query(sql, params);
}
var r2Client;
function getR2Client() {
  const { accountId: account, bucket: targetBucket } = requireConfig();
  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${account}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY
      }
    });
  }
  return { client: r2Client, bucket: targetBucket };
}
async function putR2Object(key, body, contentType) {
  const { client, bucket: targetBucket } = getR2Client();
  await client.send(new PutObjectCommand({ Bucket: targetBucket, Key: key, Body: body, ContentType: contentType }));
  return { key, url: `/api/media/${encodeURIComponent(key)}` };
}
async function getR2Object(key) {
  const { client, bucket: targetBucket } = getR2Client();
  return client.send(new GetObjectCommand({ Bucket: targetBucket, Key: key }));
}

// server/stripe.ts
import Stripe from "stripe";
var stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "", { apiVersion: "2026-07-29.dahlia" });
async function createPlusCheckout(user, origin, billing = "monthly") {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_NOT_CONFIGURED");
  const priceId = billing === "yearly" ? process.env.STRIPE_PLUS_YEARLY_PRICE_ID : process.env.STRIPE_PLUS_MONTHLY_PRICE_ID;
  if (!priceId) throw new Error(billing === "yearly" ? "STRIPE_YEARLY_PRICE_NOT_CONFIGURED" : "STRIPE_MONTHLY_PRICE_NOT_CONFIGURED");
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer_email: user.email ?? void 0,
    client_reference_id: String(user.id),
    allow_promotion_codes: true,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: { user_id: String(user.id), customer_name: user.name ?? "" },
    success_url: `${origin}/?checkout=success`,
    cancel_url: `${origin}/?checkout=cancelled`
  });
  return session.url;
}
async function handleStripeWebhook(rawBody, signature) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) throw new Error("STRIPE_WEBHOOK_NOT_CONFIGURED");
  const event = stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET);
  if (event.id.startsWith("evt_test_")) return { verified: true };
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const userId = Number(session.metadata?.user_id ?? session.client_reference_id);
    if (userId && session.subscription) {
      await d1Execute("UPDATE app_profiles SET plan = 'plus', stripe_customer_id = ?, stripe_subscription_id = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?", [String(session.customer ?? ""), String(session.subscription), userId]);
    }
  }
  if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
    const subscription = event.data.object;
    if (subscription.status === "canceled" || subscription.status === "unpaid" || subscription.status === "incomplete_expired") {
      await d1Execute("UPDATE app_profiles SET plan = 'free', updated_at = CURRENT_TIMESTAMP WHERE stripe_subscription_id = ?", [subscription.id]);
    }
  }
  return { received: true };
}

// server/routers.ts
import { parse as parseCookie } from "cookie";

// server/_core/heartbeat.ts
import { TRPCError as TRPCError3 } from "@trpc/server";
var SERVICE = "webdevtoken.v1.WebDevService";
var buildEndpoint = (rpc) => {
  if (!ENV.forgeApiUrl) {
    throw new TRPCError3({
      code: "INTERNAL_SERVER_ERROR",
      message: "Heartbeat service URL is not configured (BUILT_IN_FORGE_API_URL)."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError3({
      code: "INTERNAL_SERVER_ERROR",
      message: "Heartbeat service API key is not configured (BUILT_IN_FORGE_API_KEY)."
    });
  }
  const baseUrl = ENV.forgeApiUrl;
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(`${SERVICE}/${rpc}`, normalizedBase).toString();
};
var callForge = async (rpc, body, userSession) => {
  const endpoint = buildEndpoint(rpc);
  const headers = {
    accept: "application/json",
    authorization: `Bearer ${ENV.forgeApiKey}`,
    "content-type": "application/json",
    "connect-protocol-version": "1"
  };
  if (userSession) {
    headers["x-manus-user-session"] = userSession;
  }
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });
  } catch (error) {
    throw new TRPCError3({
      code: "INTERNAL_SERVER_ERROR",
      message: `Heartbeat ${rpc} network error: ${String(error)}`
    });
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw mapForgeError(response, detail, rpc);
  }
  return await response.json();
};
var mapForgeError = (response, detail, rpc) => {
  const status = response.status;
  let code = "INTERNAL_SERVER_ERROR";
  if (status === 401) code = "UNAUTHORIZED";
  else if (status === 403) code = "FORBIDDEN";
  else if (status === 404) code = "NOT_FOUND";
  else if (status === 400 || status === 422) code = "BAD_REQUEST";
  else if (status === 409) code = "CONFLICT";
  else if (status === 429) code = "TOO_MANY_REQUESTS";
  return new TRPCError3({
    code,
    message: `Heartbeat ${rpc} failed (${status})${detail ? `: ${detail}` : ""}`
  });
};
var stringifyPayload = (payload) => {
  if (payload === void 0 || payload === null) return "{}";
  if (typeof payload === "string") return payload;
  return JSON.stringify(payload);
};
var validateCallbackPath = (path3) => {
  if (!path3 || !path3.startsWith("/api/scheduled/")) {
    throw new TRPCError3({
      code: "BAD_REQUEST",
      message: "callback path must start with /api/scheduled/"
    });
  }
};
async function createHeartbeatJob(job, userSession) {
  validateCallbackPath(job.path);
  return callForge(
    "CreateHeartbeatJob",
    {
      name: job.name,
      cronExpression: job.cron,
      callbackPath: job.path,
      callbackMethod: job.method ?? "POST",
      callbackPayload: stringifyPayload(job.payload),
      description: job.description ?? ""
    },
    userSession
  );
}

// server/routers.ts
var planLimits = {
  free: { events: 1, healthDays: 90, songs: 3, media: 3, mediaBytes: 10 * 1024 * 1024, declarationsPerMonth: 3 },
  plus: { events: 10, healthDays: 3650, songs: 100, media: 30, mediaBytes: 250 * 1024 * 1024, declarationsPerMonth: 100 }
};
function canDeleteDeclaration(actorId, actorRole, ownerId) {
  return actorRole === "admin" || actorId === ownerId;
}
async function getProfile(userId) {
  const rows = await d1Query("SELECT plan, theme_color, oshiname, cheer_text, icon_key FROM app_profiles WHERE user_id = ? LIMIT 1", [userId]);
  if (rows[0]) return rows[0];
  await d1Execute("INSERT INTO app_profiles (user_id) VALUES (?)", [userId]);
  return { plan: "free", theme_color: "#7c3aed", oshiname: "My\u63A8\u3057", cheer_text: "\u4ECA\u65E5\u3082\u9811\u5F35\u3063\u305F\u306D\u3002\u63A8\u3057\u306B\u4F1A\u3046\u65E5\u307E\u3067\u4E00\u6B69\u305A\u3064\u3002", icon_key: null };
}
async function enforceLimit(userId, resource) {
  const profile = await getProfile(userId);
  const limit = planLimits[profile.plan][resource];
  if (resource === "events") {
    const rows = await d1Query("SELECT COUNT(*) AS count FROM events WHERE user_id = ?", [userId]);
    if (Number(rows[0]?.count ?? 0) >= limit) throw new Error("FREE_LIMIT_EVENTS");
  }
  if (resource === "songs") {
    const rows = await d1Query("SELECT COUNT(*) AS count FROM songs WHERE user_id = ?", [userId]);
    if (Number(rows[0]?.count ?? 0) >= limit) throw new Error("FREE_LIMIT_SONGS");
  }
  if (resource === "declarationsPerMonth") {
    const rows = await d1Query("SELECT COUNT(*) AS count FROM declarations WHERE user_id = ? AND created_at >= date('now','start of month')", [userId]);
    if (Number(rows[0]?.count ?? 0) >= limit) throw new Error("FREE_LIMIT_DECLARATIONS");
  }
  return profile;
}
var eventInput = z2.object({ title: z2.string().min(1).max(80), eventDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/), targetWeight: z2.number().positive().optional(), targetText: z2.string().max(200).optional() });
var healthInput = z2.object({ logDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/), weight: z2.number().positive().optional(), bodyFat: z2.number().min(0).max(100).optional(), mealNote: z2.string().max(300).optional(), exerciseMinutes: z2.number().int().min(0).max(1440).optional(), sleepHours: z2.number().min(0).max(24).optional(), waterMl: z2.number().int().min(0).max(2e4).optional(), mood: z2.number().int().min(1).max(5).optional(), oshikatsuNote: z2.string().max(500).optional() });
var appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true };
    })
  }),
  app: router({
    bootstrap: protectedProcedure.query(async ({ ctx }) => {
      const userId = ctx.user.id;
      const profile = await getProfile(userId);
      const events = await d1Query("SELECT * FROM events WHERE user_id = ? ORDER BY event_date ASC", [userId]);
      const logs = await d1Query("SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 365", [userId]);
      const songs = await d1Query("SELECT * FROM songs WHERE user_id = ? ORDER BY created_at DESC", [userId]);
      const expenses = await d1Query("SELECT * FROM expenses WHERE user_id = ? ORDER BY spent_on DESC LIMIT 100", [userId]);
      const declarations = await d1Query("SELECT id, user_id, body, anonymous, visibility, created_at FROM declarations WHERE deleted_at IS NULL AND reported = 0 AND (visibility = 'public' OR user_id = ?) ORDER BY created_at DESC LIMIT 30", [userId]);
      const notifications = await d1Query("SELECT id, body, kind, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10", [userId]);
      const logCount = Number((await d1Query("SELECT COUNT(*) AS count FROM health_logs WHERE user_id = ?", [userId]))[0]?.count ?? 0);
      await d1Execute("UPDATE reward_goals SET unlocked = CASE WHEN ? >= required_progress THEN 1 ELSE 0 END WHERE user_id = ?", [logCount, userId]);
      const rewardGoals = await d1Query("SELECT id, title, amount, required_progress, unlocked, created_at FROM reward_goals WHERE user_id = ? ORDER BY created_at DESC", [userId]);
      const trainingChecklists = await d1Query("SELECT id, mode, item, completed FROM training_checklists WHERE user_id = ? ORDER BY id ASC", [userId]);
      return { profile, limits: planLimits[profile.plan], events, logs, songs, expenses, declarations, notifications, rewardGoals, trainingChecklists };
    }),
    updateProfile: protectedProcedure.input(z2.object({ oshiname: z2.string().min(1).max(60), themeColor: z2.string().regex(/^#[0-9a-fA-F]{6}$/), cheerText: z2.string().min(1).max(160), iconKey: z2.string().max(240).optional() })).mutation(async ({ ctx, input }) => {
      await getProfile(ctx.user.id);
      await d1Execute("UPDATE app_profiles SET oshiname = ?, theme_color = ?, cheer_text = ?, icon_key = COALESCE(?, icon_key), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?", [input.oshiname, input.themeColor, input.cheerText, input.iconKey ?? null, ctx.user.id]);
      return getProfile(ctx.user.id);
    }),
    createEvent: protectedProcedure.input(eventInput).mutation(async ({ ctx, input }) => {
      await enforceLimit(ctx.user.id, "events");
      await d1Execute("INSERT INTO events (user_id, title, event_date, target_weight, target_text) VALUES (?, ?, ?, ?, ?)", [ctx.user.id, input.title, input.eventDate, input.targetWeight ?? null, input.targetText ?? null]);
      return { ok: true, safetyWarning: input.targetWeight && (input.targetWeight < 35 || input.targetWeight > 180) ? "\u76EE\u6A19\u5024\u306F\u4F53\u683C\u3084\u5065\u5EB7\u72B6\u614B\u3067\u7570\u306A\u308A\u307E\u3059\u3002\u98DF\u4E8B\u3092\u6975\u7AEF\u306B\u5236\u9650\u305B\u305A\u3001\u5FC5\u8981\u306A\u3089\u533B\u7642\u5C02\u9580\u8077\u3078\u76F8\u8AC7\u3057\u3066\u304F\u3060\u3055\u3044\u3002" : null };
    }),
    saveHealthLog: protectedProcedure.input(healthInput).mutation(async ({ ctx, input }) => {
      const profile = await getProfile(ctx.user.id);
      const oldest = /* @__PURE__ */ new Date();
      oldest.setDate(oldest.getDate() - planLimits[profile.plan].healthDays);
      if (input.logDate < oldest.toISOString().slice(0, 10)) throw new Error("FREE_LIMIT_HEALTH_HISTORY");
      await d1Execute(`INSERT INTO health_logs (user_id, log_date, weight, body_fat, meal_note, exercise_minutes, sleep_hours, water_ml, mood, oshikatsu_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, log_date) DO UPDATE SET weight=excluded.weight, body_fat=excluded.body_fat, meal_note=excluded.meal_note, exercise_minutes=excluded.exercise_minutes, sleep_hours=excluded.sleep_hours, water_ml=excluded.water_ml, mood=excluded.mood, oshikatsu_note=excluded.oshikatsu_note`, [ctx.user.id, input.logDate, input.weight ?? null, input.bodyFat ?? null, input.mealNote ?? null, input.exerciseMinutes ?? null, input.sleepHours ?? null, input.waterMl ?? null, input.mood ?? null, input.oshikatsuNote ?? null]);
      return { ok: true };
    }),
    createSong: protectedProcedure.input(z2.object({ title: z2.string().min(1).max(100), youtubeUrl: z2.string().url(), exerciseType: z2.enum(["walking", "plank", "dance"]), mets: z2.number().min(1).max(12) })).mutation(async ({ ctx, input }) => {
      await enforceLimit(ctx.user.id, "songs");
      await d1Execute("INSERT INTO songs (user_id, title, youtube_url, exercise_type, mets) VALUES (?, ?, ?, ?, ?)", [ctx.user.id, input.title, input.youtubeUrl, input.exerciseType, input.mets]);
      return { ok: true };
    }),
    addExpense: protectedProcedure.input(z2.object({ spentOn: z2.string(), category: z2.enum(["ticket", "goods", "travel", "meal", "other"]), amount: z2.number().int().positive().max(1e7), note: z2.string().max(200).optional() })).mutation(async ({ ctx, input }) => {
      await d1Execute("INSERT INTO expenses (user_id, spent_on, category, amount, note) VALUES (?, ?, ?, ?, ?)", [ctx.user.id, input.spentOn, input.category, input.amount, input.note ?? null]);
      return { ok: true, healthWarning: input.category === "meal" && input.amount < 300 ? "\u98DF\u4E8B\u3092\u6975\u7AEF\u306B\u524A\u3089\u305A\u3001\u4F53\u8ABF\u3068\u6804\u990A\u3092\u512A\u5148\u3057\u307E\u3057\u3087\u3046\u3002" : null };
    }),
    createDeclaration: protectedProcedure.input(z2.object({ body: z2.string().min(1).max(500), anonymous: z2.boolean().default(true), visibility: z2.enum(["private", "public"]).default("private") })).mutation(async ({ ctx, input }) => {
      await enforceLimit(ctx.user.id, "declarationsPerMonth");
      await d1Execute("INSERT INTO declarations (user_id, body, anonymous, visibility) VALUES (?, ?, ?, ?)", [ctx.user.id, input.body, input.anonymous ? 1 : 0, input.visibility]);
      return { ok: true };
    }),
    reportDeclaration: protectedProcedure.input(z2.object({ id: z2.number().int().positive() })).mutation(async ({ input }) => {
      await d1Execute("UPDATE declarations SET reported = 1 WHERE id = ?", [input.id]);
      return { ok: true };
    }),
    deleteDeclaration: protectedProcedure.input(z2.object({ id: z2.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const allowed = canDeleteDeclaration(ctx.user.id, ctx.user.role, input.id);
      await d1Execute("UPDATE declarations SET deleted_at = CURRENT_TIMESTAMP WHERE id = ? AND (user_id = ? OR ? = 1)", [input.id, ctx.user.id, allowed ? 1 : 0]);
      return { ok: true, allowed };
    }),
    exportCsv: protectedProcedure.query(async ({ ctx }) => {
      const rows = await d1Query("SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date ASC", [ctx.user.id]);
      const header = "log_date,weight,body_fat,exercise_minutes,sleep_hours,water_ml,mood,meal_note,oshikatsu_note";
      const csv = [header, ...rows.map((row) => [row.log_date, row.weight, row.body_fat, row.exercise_minutes, row.sleep_hours, row.water_ml, row.mood, row.meal_note, row.oshikatsu_note].map((value) => `\\"${String(value ?? "").replaceAll('"', '\\"\\"')}\\"`).join(","))].join("\\n");
      return { csv };
    }),
    createRewardGoal: protectedProcedure.input(z2.object({ title: z2.string().min(1).max(80), amount: z2.number().int().min(0).max(1e7), requiredProgress: z2.number().int().min(1).max(3650) })).mutation(async ({ ctx, input }) => {
      await d1Execute("INSERT INTO reward_goals (user_id, title, amount, required_progress) VALUES (?, ?, ?, ?)", [ctx.user.id, input.title, input.amount, input.requiredProgress]);
      return { ok: true };
    }),
    generateTrainingPlan: protectedProcedure.input(z2.object({ mode: z2.enum(["standing_travel", "long_walk", "remote_event"]) })).mutation(async ({ ctx, input }) => {
      const items = input.mode === "long_walk" ? ["15\u5206\u306E\u3086\u3063\u304F\u308A\u30A6\u30A9\u30FC\u30AF", "\u3075\u304F\u3089\u306F\u304E\u30B9\u30C8\u30EC\u30C3\u30C1 30\u79D2", "\u6C34\u5206\u3092\u6301\u3063\u3066\u51FA\u767A", "\u8DB3\u306B\u5408\u3046\u9774\u3092\u78BA\u8A8D"] : input.mode === "remote_event" ? ["\u80A9\u30FB\u9996\u3092\u307B\u3050\u3059 3\u5206", "\u5EA7\u3063\u305F\u307E\u307E\u4F53\u5E79 20\u79D2", "\u753B\u9762\u304B\u3089\u76EE\u3092\u4F11\u3081\u308B", "\u6C34\u5206\u3092\u624B\u5143\u306B\u7F6E\u304F"] : ["\u30B9\u30AF\u30EF\u30C3\u30C8 10\u56DE", "\u30D7\u30E9\u30F3\u30AF 20\u79D2", "\u8DB3\u9996\u56DE\u3057 \u5DE6\u53F3", "\u4F11\u61A9\u7528\u306E\u98F2\u307F\u7269\u3092\u6E96\u5099", "\u7ACB\u3061\u3063\u3071\u306A\u3057\u306E\u5408\u9593\u306B\u5EA7\u308B"];
      await d1Execute("DELETE FROM training_checklists WHERE user_id = ?", [ctx.user.id]);
      for (const item of items) await d1Execute("INSERT INTO training_checklists (user_id, mode, item) VALUES (?, ?, ?)", [ctx.user.id, input.mode, item]);
      return { ok: true, items };
    }),
    toggleTrainingChecklist: protectedProcedure.input(z2.object({ id: z2.number().int().positive(), completed: z2.boolean() })).mutation(async ({ ctx, input }) => {
      await d1Execute("UPDATE training_checklists SET completed = ? WHERE id = ? AND user_id = ?", [input.completed ? 1 : 0, input.id, ctx.user.id]);
      return { ok: true };
    }),
    getPlan: protectedProcedure.query(async ({ ctx }) => {
      const profile = await getProfile(ctx.user.id);
      return { plan: profile.plan, limits: planLimits[profile.plan] };
    }),
    createCheckout: protectedProcedure.input(z2.object({ billing: z2.enum(["monthly", "yearly"]).default("monthly") })).mutation(async ({ ctx, input }) => {
      const url = await createPlusCheckout(ctx.user, ctx.req.headers.origin ?? "", input.billing);
      return { url };
    }),
    enableDailyCheer: protectedProcedure.mutation(async ({ ctx }) => {
      const existing = await d1Query("SELECT schedule_task_uid FROM notification_settings WHERE user_id = ? LIMIT 1", [ctx.user.id]);
      if (existing[0]?.schedule_task_uid) return { taskUid: existing[0].schedule_task_uid, alreadyEnabled: true };
      const sessionToken = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
      const job = await createHeartbeatJob({ name: `daily-cheer-${ctx.user.id}`, cron: "0 0 8 * * *", path: "/api/scheduled/daily-cheer", description: "Daily encouragement notification" }, sessionToken);
      await d1Execute("INSERT INTO notification_settings (user_id, enabled, local_time, schedule_task_uid) VALUES (?, 1, '08:00', ?) ON CONFLICT(user_id) DO UPDATE SET enabled = 1, schedule_task_uid = excluded.schedule_task_uid, updated_at = CURRENT_TIMESTAMP", [ctx.user.id, job.taskUid]);
      return { taskUid: job.taskUid, alreadyEnabled: false };
    })
  })
});

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user
  };
}

// server/_core/vite.ts
import express from "express";
import fs2 from "fs";
import { nanoid } from "nanoid";
import path2 from "path";
import { createServer as createViteServer } from "vite";

// vite.config.ts
import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import { vitePluginManusRuntime } from "vite-plugin-manus-runtime";
var PROJECT_ROOT = import.meta.dirname;
var LOG_DIR = path.join(PROJECT_ROOT, ".manus-logs");
var MAX_LOG_SIZE_BYTES = 1 * 1024 * 1024;
var TRIM_TARGET_BYTES = Math.floor(MAX_LOG_SIZE_BYTES * 0.6);
function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}
function trimLogFile(logPath, maxSize) {
  try {
    if (!fs.existsSync(logPath) || fs.statSync(logPath).size <= maxSize) {
      return;
    }
    const lines = fs.readFileSync(logPath, "utf-8").split("\n");
    const keptLines = [];
    let keptBytes = 0;
    const targetSize = TRIM_TARGET_BYTES;
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineBytes = Buffer.byteLength(`${lines[i]}
`, "utf-8");
      if (keptBytes + lineBytes > targetSize) break;
      keptLines.unshift(lines[i]);
      keptBytes += lineBytes;
    }
    fs.writeFileSync(logPath, keptLines.join("\n"), "utf-8");
  } catch {
  }
}
function writeToLogFile(source, entries) {
  if (entries.length === 0) return;
  ensureLogDir();
  const logPath = path.join(LOG_DIR, `${source}.log`);
  const lines = entries.map((entry) => {
    const ts = (/* @__PURE__ */ new Date()).toISOString();
    return `[${ts}] ${JSON.stringify(entry)}`;
  });
  fs.appendFileSync(logPath, `${lines.join("\n")}
`, "utf-8");
  trimLogFile(logPath, MAX_LOG_SIZE_BYTES);
}
function vitePluginManusDebugCollector() {
  return {
    name: "manus-debug-collector",
    transformIndexHtml(html) {
      if (process.env.NODE_ENV === "production") {
        return html;
      }
      return {
        html,
        tags: [
          {
            tag: "script",
            attrs: {
              src: "/__manus__/debug-collector.js",
              defer: true
            },
            injectTo: "head"
          }
        ]
      };
    },
    configureServer(server) {
      server.middlewares.use("/__manus__/logs", (req, res, next) => {
        if (req.method !== "POST") {
          return next();
        }
        const handlePayload = (payload) => {
          if (payload.consoleLogs?.length > 0) {
            writeToLogFile("browserConsole", payload.consoleLogs);
          }
          if (payload.networkRequests?.length > 0) {
            writeToLogFile("networkRequests", payload.networkRequests);
          }
          if (payload.sessionEvents?.length > 0) {
            writeToLogFile("sessionReplay", payload.sessionEvents);
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));
        };
        const reqBody = req.body;
        if (reqBody && typeof reqBody === "object") {
          try {
            handlePayload(reqBody);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
          return;
        }
        let body = "";
        req.on("data", (chunk) => {
          body += chunk.toString();
        });
        req.on("end", () => {
          try {
            const payload = JSON.parse(body);
            handlePayload(payload);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
        });
      });
    }
  };
}
var plugins = [react(), tailwindcss(), jsxLocPlugin(), vitePluginManusRuntime(), vitePluginManusDebugCollector()];
var vite_config_default = defineConfig({
  plugins,
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets")
    }
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true
  },
  server: {
    host: true,
    allowedHosts: [
      ".manuspre.computer",
      ".manus.computer",
      ".manus-asia.computer",
      ".manuscomputer.ai",
      ".manusvm.computer",
      "localhost",
      "127.0.0.1"
    ],
    fs: {
      strict: true,
      deny: ["**/.*"]
    }
  }
});

// server/_core/vite.ts
async function setupVite(app, server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true
  };
  const vite = await createViteServer({
    ...vite_config_default,
    configFile: false,
    server: serverOptions,
    appType: "custom"
  });
  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path2.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );
      let template = await fs2.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
}
function serveStatic(app) {
  const distPath = process.env.NODE_ENV === "development" ? path2.resolve(import.meta.dirname, "../..", "dist", "public") : path2.resolve(import.meta.dirname, "public");
  if (!fs2.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }
  app.use(express.static(distPath));
  app.use("*", (_req, res) => {
    res.sendFile(path2.resolve(distPath, "index.html"));
  });
}

// server/_core/index.ts
import sharp from "sharp";
import { randomUUID } from "node:crypto";
function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}
async function findAvailablePort(startPort = 3e3) {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}
async function startServer() {
  const app = express2();
  const server = createServer(app);
  app.post("/api/stripe/webhook", express2.raw({ type: "application/json" }), async (req, res) => {
    try {
      const signature = req.headers["stripe-signature"];
      if (typeof signature !== "string") return res.status(400).json({ error: "missing signature" });
      const result = await handleStripeWebhook(req.body, signature);
      return res.json(result);
    } catch (error) {
      console.error("[Stripe Webhook]", error);
      return res.status(400).json({ error: error instanceof Error ? error.message : "webhook failed" });
    }
  });
  app.post("/api/media/upload", express2.raw({ type: "image/*", limit: "12mb" }), async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? []);
      if (!body.length) return res.status(400).json({ error: "empty file" });
      const profile = (await d1Query("SELECT plan FROM app_profiles WHERE user_id = ? LIMIT 1", [user.id]))[0] ?? { plan: "free" };
      const maxBytes = profile.plan === "plus" ? 250 * 1024 * 1024 : 10 * 1024 * 1024;
      const maxFiles = profile.plan === "plus" ? 30 : 3;
      const count = (await d1Query("SELECT COUNT(*) AS count FROM media_assets WHERE user_id = ?", [user.id]))[0]?.count ?? 0;
      const usedBytes = (await d1Query("SELECT COALESCE(SUM(bytes), 0) AS total FROM media_assets WHERE user_id = ?", [user.id]))[0]?.total ?? 0;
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
      const key = String(req.params["0"] ?? "");
      const owned = await d1Query("SELECT object_key, mime_type FROM media_assets WHERE user_id = ? AND object_key = ? LIMIT 1", [user.id, key]);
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
      const settings = await d1Query("SELECT user_id, enabled, rest_day FROM notification_settings WHERE schedule_task_uid = ? LIMIT 1", [user.taskUid]);
      if (!settings[0]) return res.json({ ok: true, skipped: "orphan" });
      if (!settings[0].enabled || settings[0].rest_day) return res.json({ ok: true, skipped: "disabled-or-rest-day" });
      const event = await d1Query("SELECT event_date FROM events WHERE user_id = ? AND event_date >= date('now') ORDER BY event_date ASC LIMIT 1", [settings[0].user_id]);
      const days = event[0] ? Math.max(0, Math.ceil(((/* @__PURE__ */ new Date(`${event[0].event_date}T23:59:59`)).getTime() - Date.now()) / 864e5)) : null;
      const body = days === null ? "\u4ECA\u65E5\u3082\u81EA\u5206\u3092\u5927\u5207\u306B\u3002\u63A8\u3057\u6D3B\u306E\u6E96\u5099\u306F\u3001\u4F11\u3080\u3053\u3068\u304B\u3089\u3067\u3082\u5927\u4E08\u592B\u3002" : `\u3042\u3068${days}\u65E5\u3001\u63A8\u3057\u306B\u4F1A\u3046\u305F\u3081\u306B\u4ECA\u65E5\u3082\u4E00\u6B69\u3002`;
      await d1Execute("INSERT INTO notifications (user_id, kind, body) VALUES (?, 'daily_cheer', ?)", [settings[0].user_id, body]);
      return res.json({ ok: true, userId: settings[0].user_id });
    } catch (error) {
      console.error("[Scheduled daily cheer]", error);
      return res.status(500).json({ error: error instanceof Error ? error.message : "scheduled notification failed" });
    }
  });
  app.use(express2.json({ limit: "50mb" }));
  app.use(express2.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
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
