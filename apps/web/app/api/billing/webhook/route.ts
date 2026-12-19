import type { NextRequest } from "next/server";
import Stripe from "stripe";
import { getDatabase } from "@openguide/db";
import { isBillingEnabled } from "@/lib/env";
import { apiError, apiErrorResponse, apiJson } from "@/lib/http";
import { updateWorkspace } from "@/lib/services/workspaces";

/**
 * POST /api/billing/webhook — Stripe webhook receiver.
 * Verifies the signature with STRIPE_WEBHOOK_SECRET and upgrades the
 * workspace plan on `checkout.session.completed`.
 */
export async function POST(request: NextRequest) {
  try {
    if (!isBillingEnabled()) {
      return apiError(404, "BILLING_DISABLED", "Billing is not enabled for this deployment.");
    }
    const secret = process.env.STRIPE_SECRET_KEY?.trim();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!secret || !webhookSecret) {
      return apiError(503, "BILLING_NOT_CONFIGURED", "Stripe is not fully configured on the server.");
    }
    const signature = request.headers.get("stripe-signature");
    if (!signature) {
      return apiError(400, "MISSING_SIGNATURE", "Missing Stripe-Signature header.");
    }

    const rawBody = await request.text();
    let event: Stripe.Event;
    try {
      event = new Stripe(secret).webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      return apiError(400, "INVALID_SIGNATURE", "Webhook signature verification failed.");
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const workspaceId = session.metadata?.workspaceId ?? session.client_reference_id ?? null;
      const plan = session.metadata?.plan;
      if (workspaceId && (plan === "pro" || plan === "enterprise")) {
        await updateWorkspace(getDatabase(), workspaceId, { plan });
      }
    }
    return apiJson({ received: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
