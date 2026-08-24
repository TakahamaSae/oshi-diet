import type { User } from "../../drizzle/schema";
import { parse as parseCookie } from "cookie";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "@shared/const";
import { d1Query } from "../cloudflare";
import { ENV } from "./env";

export type WorkerContext = {
  req: any;
  res: any;
  user: User | null;
};

let workerCookieSecret = ENV.cookieSecret;

export function setWorkerAuthConfig(config: { cookieSecret?: string }) {
  workerCookieSecret = config.cookieSecret || ENV.cookieSecret;
}

export function toExpressRequest(request: Request) {
  const url = new URL(request.url);
  const headers = Object.fromEntries(request.headers.entries());
  return {
    protocol: url.protocol.replace(":", ""),
    hostname: url.hostname,
    path: url.pathname,
    originalUrl: `${url.pathname}${url.search}`,
    headers,
    get(name: string) { return headers[name.toLowerCase()]; },
  };
}

async function authenticateWorkerRequest(req: any): Promise<User | null> {
  const cookieValue = parseCookie(req.headers.cookie ?? "")[COOKIE_NAME];
  if (!cookieValue || !workerCookieSecret) return null;
  try {
    const { payload } = await jwtVerify(cookieValue, new TextEncoder().encode(workerCookieSecret), { algorithms: ["HS256"] });
    const openId = typeof payload.openId === "string" ? payload.openId : "";
    if (!openId) return null;
    const rows = await d1Query<User>("SELECT id, openId, name, email, loginMethod, role, createdAt, updatedAt, lastSignedIn FROM users WHERE openId = ? LIMIT 1", [openId]);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function createWorkerContext(req: any, res: any, authenticate = authenticateWorkerRequest): Promise<WorkerContext> {
  let user: User | null = null;
  try {
    user = await authenticate(req);
  } catch {
    user = null;
  }
  return { req, res, user };
}

export async function createWorkerRequestContext(request: Request, res: any, authenticate = authenticateWorkerRequest): Promise<WorkerContext> {
  return createWorkerContext(toExpressRequest(request), res, authenticate);
}
