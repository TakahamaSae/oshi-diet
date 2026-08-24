import { createWorkerRequestContext } from "../server/_core/workerContext";
import { handleStripeWebhook, setStripeRuntimeConfig } from "../server/stripe";
import { runDailyCheer, type CheerDatabase } from "./dailyCheer";

export async function handleProtectedSmoke(request: Request, authenticate: (req: any) => Promise<any>) {
  const context = await createWorkerRequestContext(request, {}, authenticate);
  if (!context.user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
  return new Response(JSON.stringify({ ok: true, userId: context.user.id }), { headers: { "content-type": "application/json" } });
}

export async function handleWorkerStripeWebhook(body: Uint8Array, signature: string, config?: { secretKey?: string; webhookSecret?: string }) {
  if (config) setStripeRuntimeConfig(config);
  return handleStripeWebhook(Buffer.from(body), signature);
}

export async function handleWorkerScheduled(db: CheerDatabase, now = Date.now()) {
  return runDailyCheer(db, now);
}
