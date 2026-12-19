import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { deleteFlow, getFlowWithSteps, updateFlow } from "@/lib/services/flows";
import { updateFlowSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "flow id");
    const flow = await getFlowWithSteps(getDatabase(), id);
    if (!flow) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
    return apiJson({ flow });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "flow id");
    const input = parseWithSchema(updateFlowSchema, await readJsonBody(request));
    const flow = await updateFlow(getDatabase(), id, input);
    if (!flow) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
    return apiJson({ flow });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "flow id");
    const deleted = await deleteFlow(getDatabase(), id);
    if (!deleted) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
    return apiJson({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
