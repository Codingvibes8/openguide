import { AiGenerationError, generateTour, type GenerateTourResult } from "@openguide/ai-builder";
import type { Database, FlowStep } from "@openguide/db";
import type { AiProvider } from "@openguide/db/types";
import { getAppUrl } from "../env";
import { ApiError } from "../errors";
import { getWorkspaceApiKeys } from "./api-keys";
import { getFlowWithSteps, replaceFlowSteps } from "./flows";
import { getProject } from "./projects";

type TourGenerator = (input: Parameters<typeof generateTour>[0]) => Promise<GenerateTourResult>;

const AI_ERROR_STATUS: Record<AiGenerationError["code"], number> = {
  NO_API_KEY: 409,
  UNSUPPORTED_PROVIDER: 400,
  EMPTY_SNAPSHOT: 422,
  NO_SAFE_STEPS: 422,
  GENERATION_FAILED: 502,
};

export interface GenerateFlowTourInput {
  flowId: string;
  snapshotHtml: string;
  goal?: string;
  provider?: AiProvider;
  pageUrl?: string;
  maxSteps?: number;
  /** When true (default) the generated steps replace the flow's steps. */
  apply?: boolean;
}

export interface GenerateFlowTourResult {
  flowId: string;
  /** Steps persisted on the flow when `apply` is true, otherwise []. */
  steps: FlowStep[];
  /** Raw generated steps (safe, selector-validated) regardless of `apply`. */
  generated: GenerateTourResult["steps"];
  source: GenerateTourResult["source"];
  warnings: string[];
  provider: GenerateTourResult["provider"];
  model: string;
  sanitized: GenerateTourResult["sanitized"];
  applied: boolean;
}

/**
 * Server-side AI tour generation for a flow: resolves the owning project and
 * workspace BYOK keys, runs the sanitized AI builder, and (optionally) saves
 * the validated steps. Keys only ever leave the DB inside this function.
 */
export async function generateFlowTour(
  db: Database,
  input: GenerateFlowTourInput,
  generate: TourGenerator = generateTour,
): Promise<GenerateFlowTourResult> {
  const flow = await getFlowWithSteps(db, input.flowId);
  if (!flow) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
  const project = await getProject(db, flow.projectId);
  if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");

  const keys = (await getWorkspaceApiKeys(db, project.workspaceId)) ?? {};
  const pageUrl = input.pageUrl?.trim() || `${getAppUrl()}/demo`;

  let result: GenerateTourResult;
  try {
    result = await generate({
      snapshotHtml: input.snapshotHtml,
      goal: input.goal,
      pageUrl,
      keys,
      provider: input.provider,
      maxSteps: input.maxSteps,
    });
  } catch (error) {
    if (error instanceof AiGenerationError) {
      throw new ApiError(AI_ERROR_STATUS[error.code], error.code, error.message);
    }
    throw error;
  }

  const apply = input.apply !== false;
  let saved: FlowStep[] = [];
  if (apply) {
    const replaced = await replaceFlowSteps(
      db,
      flow.id,
      result.steps.map((step) => ({
        cssSelector: step.cssSelector,
        title: step.title,
        bodyMarkdown: step.bodyMarkdown,
        placement: step.placement,
        triggerNext: step.triggerNext,
      })),
    );
    if (!replaced) throw new ApiError(404, "FLOW_NOT_FOUND", "Flow not found.");
    saved = replaced;
  }

  return {
    flowId: flow.id,
    steps: saved,
    generated: result.steps,
    source: result.source,
    warnings: result.warnings,
    provider: result.provider,
    model: result.model,
    sanitized: result.sanitized,
    applied: apply,
  };
}
