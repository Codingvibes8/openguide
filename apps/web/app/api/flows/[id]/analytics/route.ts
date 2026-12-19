import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema } from "@/lib/http";
import { daysQuerySchema } from "@/lib/validation";
import { requireApiUser } from "@/lib/session";
import { getFlowAnalytics } from "@/lib/services/flows";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** GET /api/flows/[id]/analytics?days=30 — funnel, drop-off, and daily trend. */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "flow id");
    const daysRaw = request.nextUrl.searchParams.get("days");
    const days = daysRaw ? parseWithSchema(daysQuerySchema, daysRaw) : 30;
    const result = await getFlowAnalytics(getDatabase(), id, { days });
    if (!result) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
    return apiJson(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
