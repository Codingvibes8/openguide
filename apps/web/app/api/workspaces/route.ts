import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { apiErrorResponse, apiJson, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { createWorkspace, listWorkspaces } from "@/lib/services/workspaces";
import { createWorkspaceSchema } from "@/lib/validation";

export async function GET() {
  try {
    await requireApiUser();
    const workspaces = await listWorkspaces(getDatabase());
    return apiJson({ workspaces });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireApiUser();
    const input = parseWithSchema(createWorkspaceSchema, await readJsonBody(request));
    const workspace = await createWorkspace(getDatabase(), input);
    return apiJson({ workspace }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
