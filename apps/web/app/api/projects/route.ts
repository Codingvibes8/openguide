import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { createProject, listProjects } from "@/lib/services/projects";
import { createProjectSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    await requireApiUser();
    const workspaceId = request.nextUrl.searchParams.get("workspaceId")?.trim();
    if (workspaceId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspaceId)) {
      throw new ApiError(400, "INVALID_ID", "Invalid workspaceId.");
    }
    const projects = await listProjects(getDatabase(), workspaceId || undefined);
    return apiJson({ projects });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireApiUser();
    const input = parseWithSchema(createProjectSchema, await readJsonBody(request));
    const project = await createProject(getDatabase(), input);
    if (!project) throw new ApiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
    return apiJson({ project }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
