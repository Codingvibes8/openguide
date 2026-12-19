import { eq, inArray } from "drizzle-orm";
import { flowSteps, flows, projects, type Database, type FlowStep } from "@openguide/db";
import type { UserTraits, WidgetConfigResponse } from "@openguide/db/types";
import { buildWidgetConfigResponse, type WidgetFlowRecord } from "../widget-config";

export interface WidgetConfigResult {
  publicKey: string;
  allowedOrigins: string[];
  config: WidgetConfigResponse;
}

/**
 * Load the project for a public key, match published flows for the page URL
 * and traits, and build the widget bootstrap payload. Returns null for an
 * unknown key.
 */
export async function loadWidgetConfig(
  db: Database,
  input: { key: string; url: string; traits: UserTraits },
): Promise<WidgetConfigResult | null> {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.publicKey, input.key))
    .limit(1);
  if (!project) return null;

  const published = await db
    .select()
    .from(flows)
    .where(eq(flows.projectId, project.id));
  const publishedFlowIds = published.filter((flow) => flow.status === "published").map((flow) => flow.id);

  const stepRows: FlowStep[] =
    publishedFlowIds.length > 0
      ? await db
          .select()
          .from(flowSteps)
          .where(inArray(flowSteps.flowId, publishedFlowIds))
          .orderBy(flowSteps.orderIndex)
      : [];

  const stepsByFlow = new Map<string, FlowStep[]>();
  for (const step of stepRows) {
    const list = stepsByFlow.get(step.flowId);
    if (list) list.push(step);
    else stepsByFlow.set(step.flowId, [step]);
  }

  const flowRecords: WidgetFlowRecord[] = published.map((flow) => ({
    id: flow.id,
    projectId: flow.projectId,
    name: flow.name,
    type: flow.type,
    urlPattern: flow.urlPattern,
    targetingRules: flow.targetingRules,
    status: flow.status,
    steps: stepsByFlow.get(flow.id) ?? [],
  }));

  return {
    publicKey: project.publicKey,
    allowedOrigins: project.allowedOrigins,
    config: buildWidgetConfigResponse(
      { name: project.name, publicKey: project.publicKey, themeJson: project.themeJson },
      flowRecords,
      { url: input.url, traits: input.traits },
    ),
  };
}

/** Load only the public-key project record (used for origin checks). */
export async function getPublicProject(
  db: Database,
  publicKey: string,
): Promise<{ id: string; publicKey: string; allowedOrigins: string[] } | null> {
  const [row] = await db
    .select({ id: projects.id, publicKey: projects.publicKey, allowedOrigins: projects.allowedOrigins })
    .from(projects)
    .where(eq(projects.publicKey, publicKey))
    .limit(1);
  return row ?? null;
}
