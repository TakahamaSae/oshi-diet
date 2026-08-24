import { describe, expect, it } from "vitest";
import Stripe from "stripe";

describe("Stripe Plus price configuration", () => {
  it("resolves the configured monthly and yearly recurring prices", async () => {
    expect(process.env.STRIPE_SECRET_KEY).toBeTruthy();
    expect(process.env.STRIPE_PLUS_MONTHLY_PRICE_ID).toMatch(/^price_/);
    expect(process.env.STRIPE_PLUS_YEARLY_PRICE_ID).toMatch(/^price_/);
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2026-07-29.dahlia" });
    const [monthly, yearly] = await Promise.all([
      stripe.prices.retrieve(process.env.STRIPE_PLUS_MONTHLY_PRICE_ID!),
      stripe.prices.retrieve(process.env.STRIPE_PLUS_YEARLY_PRICE_ID!),
    ]);
    expect(monthly.id).toBe(process.env.STRIPE_PLUS_MONTHLY_PRICE_ID);
    expect(monthly.type).toBe("recurring");
    expect(monthly.recurring?.interval).toBe("month");
    expect(yearly.id).toBe(process.env.STRIPE_PLUS_YEARLY_PRICE_ID);
    expect(yearly.type).toBe("recurring");
    expect(yearly.recurring?.interval).toBe("year");
  }, 30_000);
});
