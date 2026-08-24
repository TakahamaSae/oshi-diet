import { beforeEach, describe, expect, it, vi } from "vitest";

const { constructEventAsync } = vi.hoisted(() => ({ constructEventAsync: vi.fn() }));

vi.mock("stripe", () => ({
  default: class MockStripe {
    webhooks = { constructEventAsync };
  },
}));

import { handleStripeWebhook, setStripeRuntimeConfig } from "./stripe";

describe("Stripe webhook runtime", () => {
  beforeEach(() => {
    constructEventAsync.mockReset();
    setStripeRuntimeConfig({ secretKey: "sk_test_runtime", webhookSecret: "whsec_runtime" });
  });

  it("uses the async signature verifier required by Workers Web Crypto", async () => {
    constructEventAsync.mockResolvedValue({ id: "evt_runtime", type: "payment_intent.succeeded", data: { object: {} } });

    const result = await handleStripeWebhook(Buffer.from("{}"), "sig_runtime");

    expect(result).toEqual({ received: true });
    expect(constructEventAsync).toHaveBeenCalledWith(expect.any(Buffer), "sig_runtime", "whsec_runtime");
  });
});
