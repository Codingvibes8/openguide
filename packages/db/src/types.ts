/**
 * Shared, dependency-free contracts used by the database package, the web app,
 * the AI builder, and (as `import type` only) the embeddable widget.
 */

export const WORKSPACE_PLANS = ["free", "pro", "enterprise"] as const;
export type WorkspacePlan = (typeof WORKSPACE_PLANS)[number];

export const FLOW_TYPES = ["tour", "checklist", "tooltip", "banner"] as const;
export type FlowType = (typeof FLOW_TYPES)[number];

export const FLOW_STATUSES = ["draft", "published"] as const;
export type FlowStatus = (typeof FLOW_STATUSES)[number];

export const STEP_PLACEMENTS = ["top", "bottom", "left", "right"] as const;
export type StepPlacement = (typeof STEP_PLACEMENTS)[number];

export const TRIGGER_NEXT = ["click", "next_btn"] as const;
export type TriggerNext = (typeof TRIGGER_NEXT)[number];

export const EVENT_TYPES = ["impression", "step_completed", "dismissed", "completed"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const AI_PROVIDERS = ["openai", "anthropic", "google"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const THEME_FONTS = ["system", "inter", "geist", "dm-sans"] as const;
export type ThemeFont = (typeof THEME_FONTS)[number];

export interface ProjectTheme {
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  mutedTextColor: string;
  borderRadius: number;
  fontFamily: ThemeFont;
}

export const DEFAULT_THEME: ProjectTheme = {
  primaryColor: "#10b981",
  accentColor: "#f59e0b",
  backgroundColor: "#0c0f14",
  textColor: "#f4f4f5",
  mutedTextColor: "#a1a1aa",
  borderRadius: 12,
  fontFamily: "system",
};

export const TARGETING_OPERATORS = ["equals", "not_equals", "contains", "exists", "in"] as const;
export type TargetingOperator = (typeof TARGETING_OPERATORS)[number];

export interface TargetingCondition {
  /** Trait key sent by the host page via `data-traits` (or a derived key such as `url.path`). */
  attribute: string;
  operator: TargetingOperator;
  /** Omitted for `exists`. `string[]` is required for `in`. */
  value?: string | string[];
}

export interface TargetingRules {
  /** Every condition must match. */
  all?: TargetingCondition[];
  /** At least one condition must match. */
  any?: TargetingCondition[];
  /** No condition may match. */
  none?: TargetingCondition[];
}

export type TraitValue = string | number | boolean | null | undefined;
export type UserTraits = Record<string, TraitValue>;

/** Decrypted shape of `workspaces.apiKeysEncrypted`. Never returned to clients. */
export interface WorkspaceApiKeys {
  openai?: string;
  anthropic?: string;
  google?: string;
  defaultProvider?: AiProvider;
}

export interface WidgetStep {
  id: string;
  flowId: string;
  orderIndex: number;
  cssSelector: string;
  title: string;
  bodyMarkdown: string;
  placement: StepPlacement;
  triggerNext: TriggerNext;
}

export interface WidgetFlow {
  id: string;
  projectId: string;
  name: string;
  type: FlowType;
  urlPattern: string;
  targetingRules: TargetingRules;
  steps: WidgetStep[];
}

export interface WidgetConfigResponse {
  apiVersion: 1;
  project: {
    name: string;
    publicKey: string;
    theme: ProjectTheme;
  };
  flows: WidgetFlow[];
}

export interface AnalyticsStepInput {
  id: string;
  orderIndex: number;
  title: string;
  cssSelector: string;
}

export interface AnalyticsEventInput {
  flowId: string;
  stepId: string | null;
  eventType: EventType;
  endUserId: string;
  createdAt: Date | string;
}

export interface StepFunnelRow {
  stepId: string;
  orderIndex: number;
  title: string;
  cssSelector: string;
  impressions: number;
  completions: number;
  dropOffs: number;
  dropOffRate: number;
  completionRate: number;
  /** Users who reached this step, capped by the previous step's reach. */
  reachedUsers: number;
  reachRate: number;
}

export interface FunnelPoint {
  label: string;
  kind: "start" | "step" | "complete";
  stepId: string | null;
  users: number;
  rate: number;
}

export interface DailyAnalyticsPoint {
  date: string;
  impressions: number;
  stepCompletions: number;
  completions: number;
}

export interface FlowAnalytics {
  flowId: string;
  totalEvents: number;
  uniqueUsers: number;
  startedUsers: number;
  completedUsers: number;
  /** 0–100; share of started users who fired a `completed` event. */
  completionRate: number;
  totalStepCompletions: number;
  totalImpressions: number;
  averageStepsPerStartedUser: number;
  steps: StepFunnelRow[];
  funnel: FunnelPoint[];
  daily: DailyAnalyticsPoint[];
}
