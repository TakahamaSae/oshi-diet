import Stripe from "stripe";
import { d1Execute } from "./cloudflare";

type StripeRuntimeConfig = { secretKey?: string; webhookSecret?: string; monthlyPriceId?: string; yearlyPriceId?: string };
let runtimeConfig: StripeRuntimeConfig = {};
export function setStripeRuntimeConfig(config: StripeRuntimeConfig) { runtimeConfig = config; }
const getConfig = () => ({ secretKey: runtimeConfig.secretKey ?? process.env.STRIPE_SECRET_KEY, webhookSecret: runtimeConfig.webhookSecret ?? process.env.STRIPE_WEBHOOK_SECRET, monthlyPriceId: runtimeConfig.monthlyPriceId ?? process.env.STRIPE_PLUS_MONTHLY_PRICE_ID, yearlyPriceId: runtimeConfig.yearlyPriceId ?? process.env.STRIPE_PLUS_YEARLY_PRICE_ID });
const getStripe = () => new Stripe(getConfig().secretKey ?? "", { apiVersion: "2026-07-29.dahlia" });

export async function createPlusCheckout(user: { id: number; email?: string | null; name?: string | null }, origin: string, billing: "monthly" | "yearly" = "monthly") {
  const config = getConfig();
  if (!config.secretKey) throw new Error("STRIPE_NOT_CONFIGURED");
  const priceId = billing === "yearly" ? config.yearlyPriceId : config.monthlyPriceId;
  if (!priceId) throw new Error(billing === "yearly" ? "STRIPE_YEARLY_PRICE_NOT_CONFIGURED" : "STRIPE_MONTHLY_PRICE_NOT_CONFIGURED");
  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    customer_email: user.email ?? undefined,
    client_reference_id: String(user.id),
    allow_promotion_codes: true,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: { user_id: String(user.id), customer_name: user.name ?? "" },
    success_url: `${origin}/?checkout=success`,
    cancel_url: `${origin}/?checkout=cancelled`,
  });
  return session.url;
}

export async function handleStripeWebhook(rawBody: Buffer, signature: string) {
  const config = getConfig();
  if (!config.webhookSecret) throw new Error("STRIPE_WEBHOOK_NOT_CONFIGURED");
  const event = await getStripe().webhooks.constructEventAsync(rawBody, signature, config.webhookSecret);
  if (event.id.startsWith("evt_test_")) return { verified: true };
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = Number(session.metadata?.user_id ?? session.client_reference_id);
    if (userId && session.subscription) {
      await d1Execute("UPDATE app_profiles SET plan = 'plus', stripe_customer_id = ?, stripe_subscription_id = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?", [String(session.customer ?? ""), String(session.subscription), userId]);
    }
  }
  if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
    const subscription = event.data.object as Stripe.Subscription;
    if (subscription.status === "canceled" || subscription.status === "unpaid" || subscription.status === "incomplete_expired") {
      await d1Execute("UPDATE app_profiles SET plan = 'free', updated_at = CURRENT_TIMESTAMP WHERE stripe_subscription_id = ?", [subscription.id]);
    }
  }
  return { received: true };
}
