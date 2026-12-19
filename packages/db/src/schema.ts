import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  AI_PROVIDERS,
  DEFAULT_THEME,
  EVENT_TYPES,
  FLOW_STATUSES,
  FLOW_TYPES,
  STEP_PLACEMENTS,
  TRIGGER_NEXT,
  WORKSPACE_PLANS,
  type ProjectTheme,
  type TargetingRules,
} from "./types";

export const workspacePlanEnum = pgEnum("workspace_plan", WORKSPACE_PLANS);
export const flowTypeEnum = pgEnum("flow_type", FLOW_TYPES);
export const flowStatusEnum = pgEnum("flow_status", FLOW_STATUSES);
export const stepPlacementEnum = pgEnum("step_placement", STEP_PLACEMENTS);
export const triggerNextEnum = pgEnum("trigger_next", TRIGGER_NEXT);
export const eventTypeEnum = pgEnum("event_type", EVENT_TYPES);

const createdAt = () =>
  timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull();

/**
 * 1. workspaces — tenant boundary. `apiKeysEncrypted` is an AES-256-GCM
 *    ciphertext of the workspace's BYOK LLM keys JSON.
 */
export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  plan: workspacePlanEnum("plan").notNull().default("free"),
  apiKeysEncrypted: text("api_keys_encrypted"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * 2. projects — an embeddable property. `publicKey` is safe to ship in HTML.
 */
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    publicKey: text("public_key").notNull(),
    allowedOrigins: jsonb("allowed_origins").$type<string[]>().notNull().default([]),
    themeJson: jsonb("theme_json").$type<ProjectTheme>().notNull().default(DEFAULT_THEME),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("projects_public_key_uidx").on(table.publicKey),
    index("projects_workspace_id_idx").on(table.workspaceId),
  ],
);

/**
 * 3. flows — a tour, checklist, tooltip, or banner matched against page URLs
 *    and optional visitor traits.
 */
export const flows = pgTable(
  "flows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: flowTypeEnum("type").notNull(),
    urlPattern: text("url_pattern").notNull().default("*"),
    targetingRules: jsonb("targeting_rules").$type<TargetingRules>().notNull().default({}),
    status: flowStatusEnum("status").notNull().default("draft"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("flows_project_id_idx").on(table.projectId),
    index("flows_project_status_idx").on(table.projectId, table.status),
    index("flows_project_type_idx").on(table.projectId, table.type),
  ],
);

/**
 * 4. flow_steps — ordered steps within a flow.
 */
export const flowSteps = pgTable(
  "flow_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    flowId: uuid("flow_id")
      .notNull()
      .references(() => flows.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull(),
    cssSelector: text("css_selector").notNull(),
    title: text("title").notNull(),
    bodyMarkdown: text("body_markdown").notNull().default(""),
    placement: stepPlacementEnum("placement").notNull().default("bottom"),
    triggerNext: triggerNextEnum("trigger_next").notNull().default("next_btn"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("flow_steps_flow_order_uidx").on(table.flowId, table.orderIndex),
    index("flow_steps_flow_id_idx").on(table.flowId),
  ],
);

/**
 * 5. flow_events — analytics events. `endUserId` is always an HMAC digest,
 *    never a raw visitor identifier.
 */
export const flowEvents = pgTable(
  "flow_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    flowId: uuid("flow_id")
      .notNull()
      .references(() => flows.id, { onDelete: "cascade" }),
    stepId: uuid("step_id").references(() => flowSteps.id, { onDelete: "set null" }),
    endUserId: text("end_user_id").notNull(),
    eventType: eventTypeEnum("event_type").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("flow_events_flow_created_idx").on(table.flowId, table.createdAt),
    index("flow_events_flow_step_idx").on(table.flowId, table.stepId),
    index("flow_events_flow_type_idx").on(table.flowId, table.eventType),
    index("flow_events_end_user_idx").on(table.endUserId),
  ],
);

export const AI_PROVIDER_VALUES = AI_PROVIDERS;

export const schema = {
  workspaces,
  projects,
  flows,
  flowSteps,
  flowEvents,
};

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Flow = typeof flows.$inferSelect;
export type NewFlow = typeof flows.$inferInsert;
export type FlowStep = typeof flowSteps.$inferSelect;
export type NewFlowStep = typeof flowSteps.$inferInsert;
export type FlowEvent = typeof flowEvents.$inferSelect;
export type NewFlowEvent = typeof flowEvents.$inferInsert;

export { sql };
