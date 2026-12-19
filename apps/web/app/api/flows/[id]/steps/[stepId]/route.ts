import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { deleteFlowStep, updateFlowStep } from "@/lib/services/flows";
import { updateStepSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string; stepId: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const { id, stepId } = await context.params;
    const flowId = parseUuidParam(id, "flow id");
    const parsedStepId = parseUuidParam(stepId, "step id");
    const input = parseWithSchema(updateStepSchema, await readJsonBody(request));
    const step = await updateFlowStep(getDatabase(), flowId, parsedStepId, input);
    if (!step) throw new ApiError(404, "STEP_NOT_FOUND", "Step not found.");
    return apiJson({ step });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const { id, stepId } = await context.params;
    const flowId = parseUuidParam(id, "flow id");
    const parsedStepId = parseUuidParam(stepId, "step id");
    const deleted = await deleteFlowStep(getDatabase(), flowId, parsedStepId);
    if (!deleted) throw new ApiError(404, "STEP_NOT_FOUND", "Step not found.");
    return apiJson({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
