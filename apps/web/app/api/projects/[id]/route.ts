import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { deleteProject, getProject, updateProject } from "@/lib/services/projects";
import { updateProjectSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "project id");
    const project = await getProject(getDatabase(), id);
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
    return apiJson({ project });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "project id");
    const input = parseWithSchema(updateProjectSchema, await readJsonBody(request));
    const project = await updateProject(getDatabase(), id, input);
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
    return apiJson({ project });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const id = parseUuidParam((await context.params).id, "project id");
    const deleted = await deleteProject(getDatabase(), id);
    if (!deleted) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
    return apiJson({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
