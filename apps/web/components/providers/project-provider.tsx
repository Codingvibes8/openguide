"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type {
  ProjectSummary,
  ProjectsResponse,
  WorkspaceSummary,
  WorkspacesResponse,
} from "@/lib/client-types";

const STORAGE_KEY = "openguide.activeProjectId";

interface ProjectContextValue {
  workspaces: WorkspaceSummary[];
  projects: ProjectSummary[];
  loading: boolean;
  error: string | null;
  activeProjectId: string | null;
  activeProject: ProjectSummary | null;
  activeWorkspace: WorkspaceSummary | null;
  setActiveProjectId: (id: string) => void;
  refresh: () => Promise<void>;
  updateProjectLocal: (project: ProjectSummary) => void;
  updateWorkspaceLocal: (workspace: WorkspaceSummary) => void;
  addProjectLocal: (project: ProjectSummary) => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

function readStoredProjectId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeProjectId(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id) window.localStorage.setItem(STORAGE_KEY, id);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private mode; selection still works in memory.
  }
}

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProjectId, setActiveProjectIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setActiveProjectId = useCallback((id: string) => {
    setActiveProjectIdState(id);
    storeProjectId(id);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [workspacePayload, projectPayload] = await Promise.all([
        apiFetch<WorkspacesResponse>("/api/workspaces"),
        apiFetch<ProjectsResponse>("/api/projects"),
      ]);
      setWorkspaces(workspacePayload.workspaces);
      setProjects(projectPayload.projects);
      setError(null);
      setActiveProjectIdState((current) => {
        const preferred = current ?? readStoredProjectId();
        const valid = preferred && projectPayload.projects.some((project) => project.id === preferred);
        const next = valid ? preferred : (projectPayload.projects[0]?.id ?? null);
        if (next) storeProjectId(next);
        return next;
      });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const updateProjectLocal = useCallback((project: ProjectSummary) => {
    setProjects((current) => current.map((item) => (item.id === project.id ? project : item)));
  }, []);

  const addProjectLocal = useCallback((project: ProjectSummary) => {
    setProjects((current) => [...current, project]);
  }, []);

  const updateWorkspaceLocal = useCallback((workspace: WorkspaceSummary) => {
    setWorkspaces((current) => current.map((item) => (item.id === workspace.id ? workspace : item)));
  }, []);

  const value = useMemo<ProjectContextValue>(() => {
    const activeProject = projects.find((project) => project.id === activeProjectId) ?? null;
    const activeWorkspace =
      workspaces.find((workspace) => workspace.id === activeProject?.workspaceId) ??
      workspaces[0] ??
      null;
    return {
      workspaces,
      projects,
      loading,
      error,
      activeProjectId,
      activeProject,
      activeWorkspace,
      setActiveProjectId,
      refresh,
      updateProjectLocal,
      updateWorkspaceLocal,
      addProjectLocal,
    };
  }, [
    workspaces,
    projects,
    loading,
    error,
    activeProjectId,
    setActiveProjectId,
    refresh,
    updateProjectLocal,
    updateWorkspaceLocal,
    addProjectLocal,
  ]);

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject(): ProjectContextValue {
  const context = useContext(ProjectContext);
  if (!context) throw new Error("useProject must be used inside <ProjectProvider>.");
  return context;
}
