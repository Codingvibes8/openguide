import { asc, eq } from "drizzle-orm";
import {
  projects,
  workspaces,
  type Database,
  type Project,
  type Workspace,
} from "@openguide/db";
import { DEFAULT_THEME, type WorkspacePlan } from "@openguide/db/types";
import { getDefaultAllowedOrigins } from "../env";
import { generatePublicKey } from "./projects";

export async function listWorkspaces(db: Database): Promise<Workspace[]> {
  return db.select().from(workspaces).orderBy(asc(workspaces.createdAt));
}

export async function getWorkspace(db: Database, id: string): Promise<Workspace | null> {
  const [row] = await db.select().from(workspaces).where(eq(workspaces.id, id)).limit(1);
  return row ?? null;
}

export async function createWorkspace(db: Database, input: { name: string }): Promise<Workspace> {
  const [row] = await db
    .insert(workspaces)
    .values({ name: input.name, plan: "free" })
    .returning();
  if (!row) throw new Error("Failed to create workspace.");
  return row;
}

export interface UpdateWorkspaceInput {
  name?: string;
  plan?: WorkspacePlan;
}

export async function updateWorkspace(
  db: Database,
  id: string,
  patch: UpdateWorkspaceInput,
): Promise<Workspace | null> {
  const updates: Partial<Pick<Workspace, "name" | "plan" | "updatedAt">> = { updatedAt: new Date() };
  if (patch.name !== undefined) updates.name = patch.name;
  if (patch.plan !== undefined) updates.plan = patch.plan;
  const [row] = await db.update(workspaces).set(updates).where(eq(workspaces.id, id)).returning();
  return row ?? null;
}

export async function deleteWorkspace(db: Database, id: string): Promise<boolean> {
  const rows = await db.delete(workspaces).where(eq(workspaces.id, id)).returning({ id: workspaces.id });
  return rows.length > 0;
}

export async function getWorkspaceProjects(db: Database, workspaceId: string): Promise<Project[]> {
  return db
    .select()
    .from(projects)
    .where(eq(projects.workspaceId, workspaceId))
    .orderBy(asc(projects.createdAt));
}

/**
 * Guarantee the dashboard has at least one workspace and project to show on
 * a fresh database. Returns the first workspace and its first project.
 */
export async function ensureDefaultWorkspace(
  db: Database,
): Promise<{ workspace: Workspace; project: Project }> {
  const existing = await db.select().from(workspaces).orderBy(asc(workspaces.createdAt)).limit(1);
  let workspace = existing[0];
  if (!workspace) workspace = await createWorkspace(db, { name: "My workspace" });

  const projectRows = await db
    .select()
    .from(projects)
    .where(eq(projects.workspaceId, workspace.id))
    .orderBy(asc(projects.createdAt))
    .limit(1);
  let project = projectRows[0];
  if (!project) {
    const [created] = await db
      .insert(projects)
      .values({
        workspaceId: workspace.id,
        name: "My app",
        publicKey: await generatePublicKey(db),
        allowedOrigins: getDefaultAllowedOrigins(),
        themeJson: { ...DEFAULT_THEME },
      })
      .returning();
    if (!created) throw new Error("Failed to create default project.");
    project = created;
  }
  return { workspace, project };
}
