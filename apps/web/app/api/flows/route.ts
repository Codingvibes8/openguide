import type { NextRequest } from "next/server";
import { z } from "zod";
import { getDatabase } from "@openguide/db";
import { FLOW_STATUSES, FLOW_TYPES } from "@openguide/db/types";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { createFlow, listFlowsByProject, type FlowWithSteps } from "@/lib/services/flows";
import { listProjects } from "@/lib/services/projects";
import { createFlowSchema } from "@/lib/validation";

const optionalTypeSchema = z.enum(FLOW_TYPES);
const optionalStatusSchema = z.enum(FLOW_STATUSES);

export async function GET(request: NextRequest) {
  try {
    await requireApiUser();
    const params = request.nextUrl.searchParams;
    const projectId = params.get("projectId")?.trim() || undefined;
    const typeRaw = params.get("type")?.trim() || undefined;
    const statusRaw = params.get("status")?.trim() || undefined;

    if (projectId) parseUuidParam(projectId, "projectId");
    const type = typeRaw ? parseWithSchema(optionalTypeSchema, typeRaw) : undefined;
    const status = statusRaw ? parseWithSchema(optionalStatusSchema, statusRaw) : undefined;

    const db = getDatabase();
    let flows: FlowWithSteps[];
    if (projectId) {
      flows = await listFlowsByProject(db, projectId);
    } else {
      const projects = await listProjects(db);
      const grouped = await Promise.all(projects.map((project) => listFlowsByProject(db, project.id)));
      flows = grouped.flat();
    }
    flows = flows.filter((flow) => (!type || flow.type === type) && (!status || flow.status === status));
    return apiJson({ flows });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireApiUser();
    const input = parseWithSchema(createFlowSchema, await readJsonBody(request));
    const flow = await createFlow(getDatabase(), input);
    if (!flow) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
    return apiJson({ flow }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
