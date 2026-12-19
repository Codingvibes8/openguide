import { matchesFlowContext } from "@openguide/db/matching";
import type {
  FlowStatus,
  FlowType,
  StepPlacement,
  TargetingRules,
  TriggerNext,
  UserTraits,
  WidgetConfigResponse,
  WidgetFlow,
  WidgetStep,
} from "@openguide/db/types";
import { sanitizeProjectTheme } from "./theme";

export interface WidgetProjectRecord {
  name: string;
  publicKey: string;
  themeJson: unknown;
}

export interface WidgetFlowRecord {
  id: string;
  projectId: string;
  name: string;
  type: FlowType;
  urlPattern: string;
  targetingRules: TargetingRules;
  status: FlowStatus;
  steps: readonly {
    id: string;
    flowId: string;
    orderIndex: number;
    cssSelector: string;
    title: string;
    bodyMarkdown: string;
    placement: StepPlacement;
    triggerNext: TriggerNext;
  }[];
}

const MAX_TRAIT_KEYS = 24;
const MAX_TRAIT_STRING = 200;

/**
 * Parse the widget's `traits` query parameter (JSON object of primitives).
 * Mirrors apps/widget/src/env.ts so targeting behaves identically.
 */
export function parseTraitsParam(raw: string | null | undefined): UserTraits {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
  const traits: UserTraits = {};
  let count = 0;
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (count >= MAX_TRAIT_KEYS) break;
    if (!key || key.length > 64) continue;
    if (typeof value === "string") {
      traits[key] = value.slice(0, MAX_TRAIT_STRING);
    } else if (typeof value === "number" && Number.isFinite(value)) {
      traits[key] = value;
    } else if (typeof value === "boolean" || value === null) {
      traits[key] = value;
    } else {
      continue;
    }
    count += 1;
  }
  return traits;
}

/**
 * Build the public widget bootstrap payload: only published flows whose URL
 * pattern and targeting rules match, with steps in display order.
 */
export function buildWidgetConfigResponse(
  project: WidgetProjectRecord,
  flows: readonly WidgetFlowRecord[],
  context: { url: string; traits: UserTraits },
): WidgetConfigResponse {
  const widgetFlows: WidgetFlow[] = [];
  for (const flow of flows) {
    if (flow.status !== "published") continue;
    const steps = [...flow.steps].sort((a, b) => a.orderIndex - b.orderIndex);
    if (steps.length === 0) continue;
    if (
      !matchesFlowContext(
        { urlPattern: flow.urlPattern, targetingRules: flow.targetingRules },
        { url: context.url, traits: context.traits },
      )
    ) {
      continue;
    }
    const widgetSteps: WidgetStep[] = steps.map((step) => ({
      id: step.id,
      flowId: flow.id,
      orderIndex: step.orderIndex,
      cssSelector: step.cssSelector,
      title: step.title,
      bodyMarkdown: step.bodyMarkdown,
      placement: step.placement,
      triggerNext: step.triggerNext,
    }));
    widgetFlows.push({
      id: flow.id,
      projectId: flow.projectId,
      name: flow.name,
      type: flow.type,
      urlPattern: flow.urlPattern,
      targetingRules: flow.targetingRules ?? {},
      steps: widgetSteps,
    });
  }
  return {
    apiVersion: 1,
    project: {
      name: project.name,
      publicKey: project.publicKey,
      theme: sanitizeProjectTheme(project.themeJson),
    },
    flows: widgetFlows,
  };
}
