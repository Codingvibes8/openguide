import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { appendFlowStep, getFlowWithSteps, replaceFlowSteps } from "@/lib/services/flows";
import { replaceStepsSchema, stepFieldsSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "flow id");
    const flow = await getFlowWithSteps(getDatabase(), id);
    if (!flow) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
    return apiJson({ steps: flow.steps });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

/** Bulk replace + reorder: the array order becomes `orderIndex`. */
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "flow id");
    const input = parseWithSchema(replaceStepsSchema, await readJsonBody(request));
    const steps = await replaceFlowSteps(getDatabase(), id, input.steps);
    if (!steps) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
    return apiJson({ steps });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

/** Append a single step to the end of the flow. */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "flow id");
    const input = parseWithSchema(stepFieldsSchema, await readJsonBody(request));
    const step = await appendFlowStep(getDatabase(), id, input);
    if (!step) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
    return apiJson({ step }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
