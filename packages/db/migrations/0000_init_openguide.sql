CREATE TYPE "public"."event_type" AS ENUM('impression', 'step_completed', 'dismissed', 'completed');--> statement-breakpoint
CREATE TYPE "public"."flow_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "public"."flow_type" AS ENUM('tour', 'checklist', 'tooltip', 'banner');--> statement-breakpoint
CREATE TYPE "public"."step_placement" AS ENUM('top', 'bottom', 'left', 'right');--> statement-breakpoint
CREATE TYPE "public"."trigger_next" AS ENUM('click', 'next_btn');--> statement-breakpoint
CREATE TYPE "public"."workspace_plan" AS ENUM('free', 'pro', 'enterprise');--> statement-breakpoint
CREATE TABLE "flow_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flow_id" uuid NOT NULL,
	"step_id" uuid,
	"end_user_id" text NOT NULL,
	"event_type" "event_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "flow_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flow_id" uuid NOT NULL,
	"order_index" integer NOT NULL,
	"css_selector" text NOT NULL,
	"title" text NOT NULL,
	"body_markdown" text DEFAULT '' NOT NULL,
	"placement" "step_placement" DEFAULT 'bottom' NOT NULL,
	"trigger_next" "trigger_next" DEFAULT 'next_btn' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "flows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "flow_type" NOT NULL,
	"url_pattern" text DEFAULT '*' NOT NULL,
	"targeting_rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "flow_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"public_key" text NOT NULL,
	"allowed_origins" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"theme_json" jsonb DEFAULT '{"primaryColor":"#10b981","accentColor":"#f59e0b","backgroundColor":"#0c0f14","textColor":"#f4f4f5","mutedTextColor":"#a1a1aa","borderRadius":12,"fontFamily":"system"}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"plan" "workspace_plan" DEFAULT 'free' NOT NULL,
	"api_keys_encrypted" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flow_events" ADD CONSTRAINT "flow_events_flow_id_flows_id_fk" FOREIGN KEY ("flow_id") REFERENCES "public"."flows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flow_events" ADD CONSTRAINT "flow_events_step_id_flow_steps_id_fk" FOREIGN KEY ("step_id") REFERENCES "public"."flow_steps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flow_steps" ADD CONSTRAINT "flow_steps_flow_id_flows_id_fk" FOREIGN KEY ("flow_id") REFERENCES "public"."flows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flows" ADD CONSTRAINT "flows_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "flow_events_flow_created_idx" ON "flow_events" USING btree ("flow_id","created_at");--> statement-breakpoint
CREATE INDEX "flow_events_flow_step_idx" ON "flow_events" USING btree ("flow_id","step_id");--> statement-breakpoint
CREATE INDEX "flow_events_flow_type_idx" ON "flow_events" USING btree ("flow_id","event_type");--> statement-breakpoint
CREATE INDEX "flow_events_end_user_idx" ON "flow_events" USING btree ("end_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "flow_steps_flow_order_uidx" ON "flow_steps" USING btree ("flow_id","order_index");--> statement-breakpoint
CREATE INDEX "flow_steps_flow_id_idx" ON "flow_steps" USING btree ("flow_id");--> statement-breakpoint
CREATE INDEX "flows_project_id_idx" ON "flows" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "flows_project_status_idx" ON "flows" USING btree ("project_id","status");--> statement-breakpoint
CREATE INDEX "flows_project_type_idx" ON "flows" USING btree ("project_id","type");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_public_key_uidx" ON "projects" USING btree ("public_key");--> statement-breakpoint
CREATE INDEX "projects_workspace_id_idx" ON "projects" USING btree ("workspace_id");