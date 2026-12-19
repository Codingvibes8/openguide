import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { projects, workspaces, type Database, type NewProject, type Project } from "@openguide/db";
import { DEFAULT_THEME, type ProjectTheme } from "@openguide/db/types";
import { getDefaultAllowedOrigins } from "../env";
import { sanitizeProjectTheme } from "../theme";

/** Allocate a collision-free public widget key (`pk_<24 hex>`). */
export async function generatePublicKey(db: Database): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const key = `pk_${randomBytes(12).toString("hex")}`;
    const existing = await db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.publicKey, key))
      .limit(1);
    if (existing.length === 0) return key;
  }
  throw new Error("Could not allocate a unique public key.");
}

export async function listProjects(db: Database, workspaceId?: string): Promise<Project[]> {
  if (workspaceId) {
    return db
      .select()
      .from(projects)
      .where(eq(projects.workspaceId, workspaceId))
      .orderBy(asc(projects.createdAt));
  }
  return db.select().from(projects).orderBy(asc(projects.createdAt));
}

export async function getProject(db: Database, id: string): Promise<Project | null> {
  const [row] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return row ?? null;
}

export async function getProjectByPublicKey(db: Database, publicKey: string): Promise<Project | null> {
  const [row] = await db.select().from(projects).where(eq(projects.publicKey, publicKey)).limit(1);
  return row ?? null;
}

export interface CreateProjectInput {
  workspaceId: string;
  name: string;
  allowedOrigins?: string[];
  theme?: Partial<ProjectTheme>;
}

export async function createProject(db: Database, input: CreateProjectInput): Promise<Project | null> {
  const workspace = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, input.workspaceId))
    .limit(1);
  if (!workspace[0]) return null;

  const theme = sanitizeProjectTheme({ ...DEFAULT_THEME, ...(input.theme ?? {}) });
  const [row] = await db
    .insert(projects)
    .values({
      workspaceId: input.workspaceId,
      name: input.name,
      publicKey: await generatePublicKey(db),
      allowedOrigins: input.allowedOrigins ?? getDefaultAllowedOrigins(),
      themeJson: theme,
    })
    .returning();
  if (!row) throw new Error("Failed to create project.");
  return row;
}

export interface UpdateProjectInput {
  name?: string;
  allowedOrigins?: string[];
  theme?: Partial<ProjectTheme>;
}

export async function updateProject(
  db: Database,
  id: string,
  patch: UpdateProjectInput,
): Promise<Project | null> {
  const existing = await getProject(db, id);
  if (!existing) return null;

  const updates: Partial<NewProject> = { updatedAt: new Date() };
  if (patch.name !== undefined) updates.name = patch.name;
  if (patch.allowedOrigins !== undefined) updates.allowedOrigins = patch.allowedOrigins;
  if (patch.theme !== undefined) {
    updates.themeJson = sanitizeProjectTheme({ ...existing.themeJson, ...patch.theme });
  }

  const [row] = await db.update(projects).set(updates).where(eq(projects.id, id)).returning();
  return row ?? null;
}

export async function deleteProject(db: Database, id: string): Promise<boolean> {
  const rows = await db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id });
  return rows.length > 0;
}
