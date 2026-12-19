import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import {
  deleteWorkspace,
  getWorkspace,
  getWorkspaceProjects,
  updateWorkspace,
} from "@/lib/services/workspaces";
import { updateWorkspaceSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "workspace id");
    const db = getDatabase();
    const workspace = await getWorkspace(db, id);
    if (!workspace) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
    const projects = await getWorkspaceProjects(db, id);
    return apiJson({ workspace, projects });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "workspace id");
    const input = parseWithSchema(updateWorkspaceSchema, await readJsonBody(request));
    const workspace = await updateWorkspace(getDatabase(), id, input);
    if (!workspace) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
    return apiJson({ workspace });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "workspace id");
    const deleted = await deleteWorkspace(getDatabase(), id);
    if (!deleted) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
    return apiJson({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
