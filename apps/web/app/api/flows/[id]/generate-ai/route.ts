import type { NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { generateFlowTour } from "@/lib/services/generate-ai";
import { generateAiSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const MAX_AI_BODY_BYTES = 3 * 1024 * 1024;

/**
 * POST /api/flows/[id]/generate-ai
 * Body: { snapshotHtml, goal?, provider?, pageUrl?, maxSteps?, apply? }
 * Sanitizes the snapshot, calls the workspace BYOK provider via AI SDK
 * structured output, validates selectors, and saves the resulting steps.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser();
    const flowId = parseUuidParam((await context.params).id, "flow id");
    const input = parseWithSchema(generateAiSchema, await readJsonBody(request, MAX_AI_BODY_BYTES));

    let pageUrl: string | undefined;
    if (input.pageUrl) {
      try {
        const parsed = new URL(input.pageUrl);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("protocol");
        pageUrl = parsed.href;
      } catch {
        throw new ApiError(400, "INVALID_URL", "`pageUrl` must be an absolute http(s) URL.");
      }
    }

    const result = await generateFlowTour(getDatabase(), {
      flowId,
      snapshotHtml: input.snapshotHtml,
      goal: input.goal,
      provider: input.provider,
      pageUrl,
      maxSteps: input.maxSteps,
      apply: input.apply,
    });
    return apiJson(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
