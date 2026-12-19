import type {
  AiProvider,
  FlowAnalytics,
  FlowStatus,
  FlowType,
  ProjectTheme,
  StepPlacement,
  TargetingRules,
  TriggerNext,
  WorkspacePlan,
} from "@openguide/db/types";

/** Serialized (JSON) shapes returned by the dashboard API routes. */

export interface WorkspaceSummary {
  id: string;
  name: string;
  plan: WorkspacePlan;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  workspaceId: string;
  name: string;
  publicKey: string;
  allowedOrigins: string[];
  themeJson: ProjectTheme;
  createdAt: string;
  updatedAt: string;
}

export interface StepSummary {
  id: string;
  flowId: string;
  orderIndex: number;
  cssSelector: string;
  title: string;
  bodyMarkdown: string;
  placement: StepPlacement;
  triggerNext: TriggerNext;
  createdAt: string;
  updatedAt: string;
}

export interface FlowSummary {
  id: string;
  projectId: string;
  name: string;
  type: FlowType;
  urlPattern: string;
  targetingRules: TargetingRules;
  status: FlowStatus;
  createdAt: string;
  updatedAt: string;
  steps: StepSummary[];
}

export interface WorkspacesResponse {
  workspaces: WorkspaceSummary[];
}

export interface ProjectsResponse {
  projects: ProjectSummary[];
}

export interface ProjectResponse {
  project: ProjectSummary;
}

export interface FlowsResponse {
  flows: FlowSummary[];
}

export interface FlowResponse {
  flow: FlowSummary;
}

export interface StepsResponse {
  steps: StepSummary[];
}

export interface StepResponse {
  step: StepSummary;
}

export interface AnalyticsResponse {
  flow: { id: string; projectId: string; name: string; type: FlowType; status: FlowStatus };
  analytics: FlowAnalytics;
  finalStepConversion: number;
}

export interface ProviderKeyStatus {
  provider: AiProvider;
  masked: string;
}

export interface KeyStatusResponse {
  configured: ProviderKeyStatus[];
  defaultProvider: AiProvider | null;
  providers: AiProvider[];
}

export interface GenerateAiResponse {
  flowId: string;
  steps: StepSummary[];
  generated: Array<{
    cssSelector: string;
    title: string;
    bodyMarkdown: string;
    placement: StepPlacement;
    triggerNext: TriggerNext;
  }>;
  source: "ai" | "fallback";
  warnings: string[];
  provider: AiProvider;
  model: string;
  sanitized: {
    inputBytes: number;
    outputBytes: number;
    elements: number;
    removedElements: number;
    redactions: number;
    truncated: boolean;
  };
  applied: boolean;
}

export type { FlowStatus, FlowType } from "@openguide/db/types";

export const FLOW_TYPE_LABELS: Record<FlowType, string> = {
  tour: "Tour",
  checklist: "Checklist",
  tooltip: "Tooltip",
  banner: "Banner",
};

export const PROVIDER_LABELS: Record<AiProvider, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google Gemini",
};

export const PLACEMENT_LABELS: Record<StepPlacement, string> = {
  top: "Top",
  bottom: "Bottom",
  left: "Left",
  right: "Right",
};

export const TRIGGER_LABELS: Record<TriggerNext, string> = {
  next_btn: "Next button",
  click: "Element click",
};

export const PLAN_LABELS: Record<WorkspacePlan, string> = {
  free: "Free",
  pro: "Pro",
  enterprise: "Enterprise",
};
