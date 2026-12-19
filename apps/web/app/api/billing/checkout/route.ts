import type { NextRequest } from "next/server";
import Stripe from "stripe";
import { getDatabase } from "@openguide/db";
import { getAppUrl, isBillingEnabled } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { getWorkspace } from "@/lib/services/workspaces";
import { checkoutSchema } from "@/lib/validation";

/**
 * POST /api/billing/checkout — creates a Stripe Checkout subscription session.
 * Only available when FEATURE_BILLING=true and Stripe env vars are configured.
 */
export async function POST(request: NextRequest) {
  try {
    await requireApiUser();
    if (!isBillingEnabled()) {
      throw new ApiError(404, "BILLING_DISABLED", "Billing is not enabled for this deployment.");
    }
    const input = parseWithSchema(checkoutSchema, await readJsonBody(request));
    const secret = process.env.STRIPE_SECRET_KEY?.trim();
    const price =
      input.plan === "pro"
        ? process.env.STRIPE_PRICE_PRO?.trim()
        : process.env.STRIPE_PRICE_ENTERPRISE?.trim();
    if (!secret || !price) {
      throw new ApiError(503, "BILLING_NOT_CONFIGURED", "Stripe is not fully configured on the server.");
    }

    const workspace = await getWorkspace(getDatabase(), input.workspaceId);
    if (!workspace) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");

    const appUrl = getAppUrl();
    const stripe = new Stripe(secret);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      success_url: `${appUrl}/settings?billing=success`,
      cancel_url: `${appUrl}/settings?billing=cancelled`,
      client_reference_id: workspace.id,
      metadata: { workspaceId: workspace.id, plan: input.plan },
      subscription_data: { metadata: { workspaceId: workspace.id, plan: input.plan } },
    });
    if (!session.url) throw new ApiError(502, "CHECKOUT_FAILED", "Stripe did not return a Checkout URL.");
    return apiJson({ url: session.url });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
