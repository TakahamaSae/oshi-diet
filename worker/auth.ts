import { COOKIE_NAME, ONE_YEAR_MS, OAUTH_STATE_COOKIE, decodeOAuthState } from "@shared/const";
import { SignJWT } from "jose";

const EXCHANGE_TOKEN_PATH = "/webdev.v1.WebDevAuthPublicService/ExchangeToken";
const GET_USER_INFO_PATH = "/webdev.v1.WebDevAuthPublicService/GetUserInfo";

type WorkerAuthConfig = {
  appId?: string;
  oauthServerUrl?: string;
  cookieSecret?: string;
};

type TokenResponse = { accessToken?: string };
type UserInfoResponse = { openId?: string; name?: string; email?: string | null; platform?: string | null; loginMethod?: string | null };

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

function parseCookie(header: string | null) {
  const result: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return result;
}

async function postJson<T>(baseUrl: string, path: string, body: unknown): Promise<T> {
  const response = await fetch(new URL(path, baseUrl), {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`OAUTH_PROVIDER_${response.status}`);
  return response.json() as Promise<T>;
}

function deriveLoginMethod(value: UserInfoResponse) {
  return value.loginMethod ?? value.platform ?? null;
}

async function createSession(openId: string, name: string, secret: string, appId: string) {
  return new SignJWT({ openId, appId, name })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(Math.floor((Date.now() + ONE_YEAR_MS) / 1000))
    .sign(new TextEncoder().encode(secret));
}

export async function handleWorkerOAuthCallback(request: Request, env: { DB: D1Database } & WorkerAuthConfig) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return json({ error: "code and state are required" }, 400);

  const stateData = decodeOAuthState(state);
  const expectedNonce = parseCookie(request.headers.get("cookie"))[OAUTH_STATE_COOKIE];
  if (!stateData.nonce || stateData.nonce !== expectedNonce) return json({ error: "invalid oauth state" }, 403);
  if (!env.appId || !env.oauthServerUrl || !env.cookieSecret) return json({ error: "OAUTH_WORKER_NOT_CONFIGURED" }, 500);

  let redirectUri = new URL("/", request.url).toString();
  try {
    const candidate = new URL(stateData.redirectUri || redirectUri);
    if (candidate.origin === url.origin) redirectUri = candidate.toString();
  } catch {
    // Keep the same-origin root fallback for malformed state redirects.
  }

  try {
    const token = await postJson<TokenResponse>(env.oauthServerUrl, EXCHANGE_TOKEN_PATH, {
      clientId: env.appId,
      grantType: "authorization_code",
      code,
      redirectUri: stateData.redirectUri || redirectUri,
    });
    if (!token.accessToken) return json({ error: "access token missing" }, 502);

    const userInfo = await postJson<UserInfoResponse>(env.oauthServerUrl, GET_USER_INFO_PATH, { accessToken: token.accessToken });
    if (!userInfo.openId) return json({ error: "openId missing from user info" }, 502);

    const now = new Date().toISOString();
    const loginMethod = deriveLoginMethod(userInfo);
    const existing = await env.DB.prepare("SELECT id FROM users WHERE openId = ? LIMIT 1").bind(userInfo.openId).first<{ id: number }>();
    if (existing) {
      await env.DB.prepare("UPDATE users SET name = ?, email = ?, loginMethod = ?, lastSignedIn = ?, updatedAt = ? WHERE openId = ?")
        .bind(userInfo.name || null, userInfo.email ?? null, loginMethod, now, now, userInfo.openId)
        .run();
    } else {
      await env.DB.prepare("INSERT INTO users (openId, name, email, loginMethod, role, createdAt, updatedAt, lastSignedIn) VALUES (?, ?, ?, ?, 'user', ?, ?, ?)")
        .bind(userInfo.openId, userInfo.name || null, userInfo.email ?? null, loginMethod, now, now, now)
        .run();
    }

    const sessionToken = await createSession(userInfo.openId, userInfo.name || "", env.cookieSecret, env.appId);
    const headers = new Headers({ location: redirectUri });
    headers.append("Set-Cookie", `${OAUTH_STATE_COOKIE}=; Path=/; Max-Age=0; SameSite=None; Secure`);
    headers.append("Set-Cookie", `${COOKIE_NAME}=${encodeURIComponent(sessionToken)}; Path=/; Max-Age=${Math.floor(ONE_YEAR_MS / 1000)}; HttpOnly; SameSite=None; Secure`);
    return new Response(null, { status: 302, headers });
  } catch (error) {
    console.error("[OAuth] Worker callback failed", error);
    return json({ error: "OAuth callback failed" }, 502);
  }
}
