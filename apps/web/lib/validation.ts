import { z } from "zod";
import { isSafeSelector } from "@openguide/ai-builder";
import {
  AI_PROVIDERS,
  FLOW_STATUSES,
  FLOW_TYPES,
  STEP_PLACEMENTS,
  TARGETING_OPERATORS,
  THEME_FONTS,
  TRIGGER_NEXT,
  WORKSPACE_PLANS,
} from "@openguide/db/types";
import { normalizeOriginPattern } from "./theme";

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color such as #10b981");

export const themeInputSchema = z
  .object({
    primaryColor: hexColor,
    accentColor: hexColor,
    backgroundColor: hexColor,
    textColor: hexColor,
    mutedTextColor: hexColor,
    borderRadius: z.number().int().min(0).max(32),
    fontFamily: z.enum(THEME_FONTS),
  })
  .partial();

export const allowedOriginsSchema = z
  .array(z.string().trim().min(1).max(200))
  .max(50)
  .superRefine((list, ctx) => {
    list.forEach((item, index) => {
      if (!normalizeOriginPattern(item)) {
        ctx.addIssue({
          code: "custom",
          path: [index],
          message: "Use an origin like https://app.example.com, https://*.example.com, or *",
        });
      }
    });
  })
  .transform((list) =>
    Array.from(
      new Set(
        list
          .map((item) => normalizeOriginPattern(item))
          .filter((value): value is string => value !== null),
      ),
    ),
  );

const targetingConditionSchema = z
  .object({
    attribute: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[A-Za-z0-9_.-]+$/, "Trait names may contain letters, numbers, dots, dashes and underscores"),
    operator: z.enum(TARGETING_OPERATORS),
    value: z.union([z.string().max(200), z.array(z.string().max(200)).max(50)]).optional(),
  })
  .superRefine((condition, ctx) => {
    if (condition.operator === "exists") return;
    if (condition.operator === "in") {
      if (!Array.isArray(condition.value) || condition.value.length === 0) {
        ctx.addIssue({ code: "custom", path: ["value"], message: '"in" needs a list of values.' });
      }
      return;
    }
    if (typeof condition.value !== "string" || condition.value.length === 0) {
      ctx.addIssue({ code: "custom", path: ["value"], message: `"${condition.operator}" needs a value.` });
    }
  })
  .transform((condition) =>
    condition.operator === "exists"
      ? { attribute: condition.attribute, operator: condition.operator }
      : condition,
  );

export const targetingRulesSchema = z.object({
  all: z.array(targetingConditionSchema).max(20).optional(),
  any: z.array(targetingConditionSchema).max(20).optional(),
  none: z.array(targetingConditionSchema).max(20).optional(),
});

// ── Workspaces ───────────────────────────────────────────────────────────────

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  plan: z.enum(WORKSPACE_PLANS).optional(),
});

const apiKeyValueSchema = z
  .string()
  .trim()
  .max(400)
  .refine((value) => value === "" || (value.length >= 8 && !/\s/.test(value)), {
    message: "API keys must be at least 8 characters with no spaces (or empty to remove).",
  });

export const updateWorkspaceKeysSchema = z.object({
  keys: z
    .object({
      openai: apiKeyValueSchema.optional(),
      anthropic: apiKeyValueSchema.optional(),
      google: apiKeyValueSchema.optional(),
    })
    .partial()
    .optional(),
  clear: z.array(z.enum(AI_PROVIDERS)).max(3).optional(),
  defaultProvider: z.enum(AI_PROVIDERS).nullable().optional(),
});

// ── Projects ─────────────────────────────────────────────────────────────────

export const createProjectSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  allowedOrigins: allowedOriginsSchema.optional(),
  theme: themeInputSchema.optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  allowedOrigins: allowedOriginsSchema.optional(),
  theme: themeInputSchema.optional(),
});

// ── Flows & steps ────────────────────────────────────────────────────────────

export const createFlowSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  type: z.enum(FLOW_TYPES),
  urlPattern: z.string().trim().min(1).max(200).default("*"),
  targetingRules: targetingRulesSchema.default({}),
  status: z.enum(FLOW_STATUSES).default("draft"),
});

export const updateFlowSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  type: z.enum(FLOW_TYPES).optional(),
  urlPattern: z.string().trim().min(1).max(200).optional(),
  targetingRules: targetingRulesSchema.optional(),
  status: z.enum(FLOW_STATUSES).optional(),
});

export const stepFieldsSchema = z.object({
  cssSelector: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .refine(isSafeSelector, {
      message: "Use a simple CSS selector (id, class, attribute, tag, or nth-of-type path).",
    }),
  title: z.string().trim().min(1).max(120),
  bodyMarkdown: z.string().max(4000).default(""),
  placement: z.enum(STEP_PLACEMENTS).default("bottom"),
  triggerNext: z.enum(TRIGGER_NEXT).default("next_btn"),
});

export const stepInputSchema = stepFieldsSchema.extend({
  id: z.string().uuid().optional(),
});

export const replaceStepsSchema = z.object({
  steps: z.array(stepInputSchema).max(40),
});

export const updateStepSchema = z.object({
  cssSelector: stepFieldsSchema.shape.cssSelector.optional(),
  title: stepFieldsSchema.shape.title.optional(),
  bodyMarkdown: z.string().max(4000).optional(),
  placement: z.enum(STEP_PLACEMENTS).optional(),
  triggerNext: z.enum(TRIGGER_NEXT).optional(),
});

export const generateAiSchema = z.object({
  goal: z.string().trim().max(400).optional(),
  provider: z.enum(AI_PROVIDERS).optional(),
  snapshotHtml: z.string().min(1, "Load the page or paste its HTML snapshot first.").max(2_000_000),
  pageUrl: z.string().max(2048).optional(),
  maxSteps: z.number().int().min(1).max(8).optional(),
  apply: z.boolean().default(true),
});

// ── Public API queries ───────────────────────────────────────────────────────

export const widgetConfigQuerySchema = z.object({
  key: z.string().trim().min(1).max(120),
  url: z.string().trim().min(1).max(2048),
  traits: z.string().max(4096).optional(),
});

export const daysQuerySchema = z.coerce.number().int().min(1).max(365).default(30);

export const checkoutSchema = z.object({
  workspaceId: z.string().uuid(),
  plan: z.enum(["pro", "enterprise"]),
});
