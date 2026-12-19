import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { getWorkspaceKeyStatus, updateWorkspaceKeys } from "@/lib/services/api-keys";
import { updateWorkspaceKeysSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Write-only BYOK key status: provider names and masked hints only. */
export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "workspace id");
    const status = await getWorkspaceKeyStatus(getDatabase(), id);
    if (!status) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
    return apiJson(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

/** Add, replace, or clear encrypted BYOK keys. Raw keys are never returned. */
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "workspace id");
    const input = parseWithSchema(updateWorkspaceKeysSchema, await readJsonBody(request));
    const status = await updateWorkspaceKeys(getDatabase(), id, input);
    if (!status) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
    return apiJson(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
