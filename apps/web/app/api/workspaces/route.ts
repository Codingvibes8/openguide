import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { apiErrorResponse, apiJson, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { createWorkspace, ensureDefaultWorkspace, listWorkspaces } from "@/lib/services/workspaces";
import { createWorkspaceSchema } from "@/lib/validation";

export async function GET() {
  try {
    await requireApiUser();
    const db = getDatabase();
    // Bootstrap a starter workspace + project on an empty self-hosted database.
    await ensureDefaultWorkspace(db);
    const workspaces = await listWorkspaces(db);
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
