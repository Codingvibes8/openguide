import { NextResponse, type NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { corsHeaders, evaluatePublicOrigin } from "@/lib/cors";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, apiJson, parseWithSchema } from "@/lib/http";
import { getPublicProject, loadWidgetConfig } from "@/lib/services/widget";
import { widgetConfigQuerySchema } from "@/lib/validation";
import { parseTraitsParam } from "@/lib/widget-config";

function searchParamsToObject(url: URL): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of url.searchParams) out[key] = value;
  return out;
}

/** CORS preflight: allowed only for origins the project whitelists. */
export async function OPTIONS(request: NextRequest) {
  try {
    const key = request.nextUrl.searchParams.get("key")?.trim();
    const origin = request.headers.get("origin");
    if (!key) {
      return new NextResponse(null, { status: 204, headers: { Allow: "GET, OPTIONS" } });
    }
    const db = getDatabase();
    const project = await getPublicProject(db, key);
    if (!project) return new NextResponse(null, { status: 403, headers: corsHeaders(null) });
    const evaluation = evaluatePublicOrigin(origin, null, project.allowedOrigins);
    if (!evaluation.allowed) return new NextResponse(null, { status: 403, headers: corsHeaders(null) });
    return new NextResponse(null, {
      status: 204,
      headers: corsHeaders(evaluation.origin, { methods: "GET,OPTIONS", headers: "content-type" }),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

/**
 * Public widget bootstrap config.
 * GET /api/v1/widget-config?key=pk_...&url=<page url>&traits=<json>
 */
export async function GET(request: NextRequest) {
  try {
    const query = parseWithSchema(widgetConfigQuerySchema, searchParamsToObject(request.nextUrl));
    let pageUrl: URL;
    try {
      pageUrl = new URL(query.url);
    } catch {
      throw new ApiError(400, "INVALID_URL", "`url` must be an absolute http(s) URL.");
    }
    if (pageUrl.protocol !== "http:" && pageUrl.protocol !== "https:") {
      throw new ApiError(400, "INVALID_URL", "`url` must be an absolute http(s) URL.");
    }

    const db = getDatabase();
    const result = await loadWidgetConfig(db, {
      key: query.key,
      url: pageUrl.href,
      traits: parseTraitsParam(query.traits),
    });
    if (!result) throw new ApiError(404, "UNKNOWN_KEY", "Unknown public key.");

    const evaluation = evaluatePublicOrigin(
      request.headers.get("origin"),
      pageUrl.href,
      result.allowedOrigins,
    );
    if (!evaluation.allowed) {
      throw new ApiError(403, "ORIGIN_NOT_ALLOWED", "This origin is not allowed for this project.");
    }

    return apiJson(result.config, {
      headers: {
        ...corsHeaders(evaluation.origin, { methods: "GET,OPTIONS" }),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
