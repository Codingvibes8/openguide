"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Palette,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_THEME,
  THEME_FONTS,
  type AiProvider,
  type ProjectTheme,
  type ThemeFont,
} from "@openguide/db/types";
import { CopyButton } from "@/components/copy-button";
import { useProject } from "@/components/providers/project-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch, apiSend, errorMessage } from "@/lib/api-client";
import {
  PLAN_LABELS,
  PROVIDER_LABELS,
  type KeyStatusResponse,
  type ProjectResponse,
  type WorkspaceSummary,
} from "@/lib/client-types";
import { cn, formatRelativeDate } from "@/lib/utils";

interface WorkspaceResponse {
  workspace: WorkspaceSummary;
}

const FONT_LABELS: Record<ThemeFont, string> = {
  system: "System UI",
  inter: "Inter",
  geist: "Geist",
  "dm-sans": "DM Sans",
};

const FONT_STACK: Record<ThemeFont, string> = {
  system: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
  inter: "Inter, ui-sans-serif, system-ui, sans-serif",
  geist: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
  "dm-sans": "'DM Sans', ui-sans-serif, system-ui, sans-serif",
};

const PROVIDER_HINTS: Record<AiProvider, string> = {
  openai: "Default model: gpt-4.1-mini",
  anthropic: "Default model: claude-sonnet-4-5",
  google: "Default model: gemini-2.5-flash",
};

const PROVIDER_PLACEHOLDERS: Record<AiProvider, string> = {
  openai: "sk-…",
  anthropic: "sk-ant-…",
  google: "AIza…",
};

function cssColor(value: string, fallback: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const pickerValue = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000";
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={pickerValue}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`${label} color picker`}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-ink-600 bg-ink-950 p-1"
        />
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={7}
          spellCheck={false}
          aria-label={`${label} hex color`}
          className="font-mono text-xs"
        />
      </div>
    </div>
  );
}

function ThemePreview({ theme }: { theme: ProjectTheme }) {
  const background = cssColor(theme.backgroundColor, DEFAULT_THEME.backgroundColor);
  const primary = cssColor(theme.primaryColor, DEFAULT_THEME.primaryColor);
  const accent = cssColor(theme.accentColor, DEFAULT_THEME.accentColor);
  const text = cssColor(theme.textColor, DEFAULT_THEME.textColor);
  const muted = cssColor(theme.mutedTextColor, DEFAULT_THEME.mutedTextColor);
  const radius = Math.max(0, Math.min(32, Number.isFinite(theme.borderRadius) ? theme.borderRadius : 12));

  return (
    <div
      className="relative flex min-h-[320px] flex-col justify-between overflow-hidden rounded-2xl border border-ink-700 p-4 transition-colors"
      style={{
        backgroundColor: background,
        color: text,
        fontFamily: FONT_STACK[theme.fontFamily] ?? FONT_STACK.system,
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full blur-3xl"
        style={{ backgroundColor: `${primary}26` }}
      />
      <div className="relative flex items-center justify-between">
        <span
          className="rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-wide uppercase"
          style={{ backgroundColor: `${accent}1f`, color: accent, borderColor: `${accent}55` }}
        >
          Live preview
        </span>
        <span className="text-[10px]" style={{ color: muted }}>
          Step 2 of 4
        </span>
      </div>

      <div className="relative my-5">
        <div
          className="mb-4 h-11 rounded-lg border border-dashed"
          style={{ borderColor: `${primary}66`, backgroundColor: `${primary}12` }}
        />
        <div
          className="p-4"
          style={{
            backgroundColor: background,
            borderRadius: radius,
            border: `1px solid ${primary}55`,
            boxShadow: `0 24px 60px -24px rgba(0,0,0,0.85), 0 0 0 4px ${primary}1f`,
          }}
        >
          <div className="text-sm font-semibold">Create a new project</div>
          <p className="mt-1.5 text-xs leading-relaxed" style={{ color: muted }}>
            Projects group events, dashboards, and teammates for one product.
          </p>
          <div className="mt-3.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium" style={{ color: muted }}>
              Skip
            </span>
            <span
              className="rounded-lg px-3 py-1.5 text-[11px] font-semibold"
              style={{ backgroundColor: primary, color: background, borderRadius: Math.max(4, radius - 4) }}
            >
              Next
            </span>
          </div>
        </div>
      </div>

      <div className="relative flex items-center justify-between">
        <span className="text-[10px]" style={{ color: muted }}>
          OpenGuide widget · themed via CSS variables
        </span>
        <div className="flex gap-1">
          {[0, 1, 2, 3].map((dot) => (
            <span
              key={dot}
              className="size-1.5 rounded-full"
              style={{ backgroundColor: dot < 2 ? primary : `${muted}55` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function PlanOption({
  name,
  plan,
  currentPlan,
  blurb,
  loading,
  billingEnabled,
  onCheckout,
}: {
  name: string;
  plan: "pro" | "enterprise";
  currentPlan: WorkspaceSummary["plan"];
  blurb: string;
  loading: boolean;
  billingEnabled: boolean;
  onCheckout: (plan: "pro" | "enterprise") => void;
}) {
  const isCurrent = currentPlan === plan;
  const included = currentPlan === "enterprise" && plan === "pro";
  const disabled = !billingEnabled || isCurrent || included || loading;
  let label = `Upgrade to ${name}`;
  if (isCurrent) label = "Current plan";
  else if (included) label = "Included in Enterprise";

  return (
    <div className="flex flex-col justify-between gap-2 rounded-xl border border-ink-700/70 bg-ink-900/50 p-3.5">
      <div>
        <div className="text-sm font-semibold text-mist-50">{name}</div>
        <div className="mt-0.5 text-[11px] leading-relaxed text-mist-500">{blurb}</div>
      </div>
      <Button
        size="sm"
        variant={plan === "pro" ? "signal" : "secondary"}
        disabled={disabled}
        onClick={() => onCheckout(plan)}
      >
        {loading ? <Loader2 className="animate-spin" /> : <CreditCard />}
        {label}
      </Button>
    </div>
  );
}

export function SettingsClient({ billingEnabled }: { billingEnabled: boolean }) {
  const {
    workspaces,
    projects,
    activeProject,
    activeWorkspace,
    activeProjectId,
    loading,
    refresh,
    updateProjectLocal,
    updateWorkspaceLocal,
    addProjectLocal,
    setActiveProjectId,
  } = useProject();

  const [projectName, setProjectName] = useState("");
  const [originsText, setOriginsText] = useState("");
  const [savingProject, setSavingProject] = useState(false);

  const [theme, setTheme] = useState<ProjectTheme>(DEFAULT_THEME);
  const [savingTheme, setSavingTheme] = useState(false);

  const [workspaceName, setWorkspaceName] = useState("");
  const [savingWorkspace, setSavingWorkspace] = useState(false);

  const [keyStatus, setKeyStatus] = useState<KeyStatusResponse | null>(null);
  const [keysLoading, setKeysLoading] = useState(false);
  const [keysError, setKeysError] = useState<string | null>(null);
  const [keyInputs, setKeyInputs] = useState<Record<AiProvider, string>>({
    openai: "",
    anthropic: "",
    google: "",
  });
  const [showKey, setShowKey] = useState<Record<AiProvider, boolean>>({
    openai: false,
    anthropic: false,
    google: false,
  });
  const [savingKeys, setSavingKeys] = useState<"all" | AiProvider | null>(null);
  const [savingDefault, setSavingDefault] = useState(false);
  const [keysReloadTick, setKeysReloadTick] = useState(0);

  const [billingPlan, setBillingPlan] = useState<"pro" | "enterprise" | null>(null);
  const [billingNotice, setBillingNotice] = useState<"success" | "cancelled" | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectWorkspace, setNewProjectWorkspace] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeProject) return;
    setProjectName(activeProject.name);
    setOriginsText(activeProject.allowedOrigins.join("\n"));
    setTheme(activeProject.themeJson);
  }, [activeProject]);

  useEffect(() => {
    if (activeWorkspace) setWorkspaceName(activeWorkspace.name);
  }, [activeWorkspace]);

  useEffect(() => {
    if (!newProjectWorkspace && workspaces[0]) setNewProjectWorkspace(workspaces[0].id);
  }, [newProjectWorkspace, workspaces]);

  useEffect(() => {
    const billing = new URLSearchParams(window.location.search).get("billing");
    if (billing === "success") {
      setBillingNotice("success");
      toast.success("Checkout complete", {
        description:
          "Stripe will confirm the subscription via webhook. Refresh to see the updated plan badge.",
      });
    } else if (billing === "cancelled") {
      setBillingNotice("cancelled");
      toast.info("Checkout cancelled", { description: "No charges were made — upgrade any time." });
    }
  }, []);

  const workspaceId = activeWorkspace?.id ?? null;

  useEffect(() => {
    if (!workspaceId) {
      setKeyStatus(null);
      return;
    }
    let cancelled = false;
    setKeysLoading(true);
    setKeysError(null);
    void (async () => {
      try {
        const status = await apiFetch<KeyStatusResponse>(`/api/workspaces/${workspaceId}/keys`);
        if (!cancelled) setKeyStatus(status);
      } catch (caught) {
        if (!cancelled) {
          setKeyStatus(null);
          setKeysError(errorMessage(caught));
        }
      } finally {
        if (!cancelled) setKeysLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, keysReloadTick]);

  const hasKeyInput = useMemo(
    () => (["openai", "anthropic", "google"] as const).some((provider) => keyInputs[provider].trim().length > 0),
    [keyInputs],
  );

  const plan = activeWorkspace?.plan ?? "free";

  function patchTheme(patch: Partial<ProjectTheme>): void {
    setTheme((current) => ({ ...current, ...patch }));
  }

  async function saveProject(): Promise<void> {
    if (!activeProject) return;
    setSavingProject(true);
    try {
      const origins = originsText
        .split(/[\n,]+/)
        .map((item) => item.trim())
        .filter(Boolean);
      const { project } = await apiSend<ProjectResponse>(`/api/projects/${activeProject.id}`, "PATCH", {
        name: projectName.trim(),
        allowedOrigins: origins,
      });
      updateProjectLocal(project);
      setProjectName(project.name);
      setOriginsText(project.allowedOrigins.join("\n"));
      toast.success("Project settings saved", {
        description: "CORS and widget config use the new origins immediately.",
      });
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSavingProject(false);
    }
  }

  async function saveTheme(): Promise<void> {
    if (!activeProject) return;
    setSavingTheme(true);
    try {
      const { project } = await apiSend<ProjectResponse>(`/api/projects/${activeProject.id}`, "PATCH", {
        theme,
      });
      updateProjectLocal(project);
      setTheme(project.themeJson);
      toast.success("Theme saved", {
        description: "The widget fetches the updated theme with its next config request.",
      });
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSavingTheme(false);
    }
  }

  async function saveWorkspace(): Promise<void> {
    if (!activeWorkspace) return;
    if (!workspaceName.trim()) {
      toast.error("Workspace name is required.");
      return;
    }
    setSavingWorkspace(true);
    try {
      const payload = await apiSend<WorkspaceResponse>(
        `/api/workspaces/${activeWorkspace.id}`,
        "PATCH",
        { name: workspaceName.trim() },
      );
      updateWorkspaceLocal(payload.workspace);
      setWorkspaceName(payload.workspace.name);
      toast.success("Workspace updated");
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSavingWorkspace(false);
    }
  }

  async function saveKeys(): Promise<void> {
    if (!activeWorkspace) return;
    const keys: Partial<Record<AiProvider, string>> = {};
    for (const provider of ["openai", "anthropic", "google"] as const) {
      const value = keyInputs[provider].trim();
      if (value) keys[provider] = value;
    }
    if (Object.keys(keys).length === 0) {
      toast.info("Enter at least one API key to save.");
      return;
    }
    setSavingKeys("all");
    try {
      const status = await apiSend<KeyStatusResponse>(
        `/api/workspaces/${activeWorkspace.id}/keys`,
        "PUT",
        { keys },
      );
      setKeyStatus(status);
      setKeyInputs({ openai: "", anthropic: "", google: "" });
      setKeysError(null);
      toast.success("API keys encrypted & saved", {
        description: "Keys are write-only: only masked hints are returned from now on.",
      });
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSavingKeys(null);
    }
  }

  async function clearKey(provider: AiProvider): Promise<void> {
    if (!activeWorkspace) return;
    setSavingKeys(provider);
    try {
      const status = await apiSend<KeyStatusResponse>(
        `/api/workspaces/${activeWorkspace.id}/keys`,
        "PUT",
        { clear: [provider] },
      );
      setKeyStatus(status);
      setKeyInputs((current) => ({ ...current, [provider]: "" }));
      toast.success(`${PROVIDER_LABELS[provider]} key removed`);
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSavingKeys(null);
    }
  }

  async function changeDefaultProvider(value: string): Promise<void> {
    if (!activeWorkspace) return;
    setSavingDefault(true);
    try {
      const status = await apiSend<KeyStatusResponse>(
        `/api/workspaces/${activeWorkspace.id}/keys`,
        "PUT",
        { defaultProvider: value === "auto" ? null : (value as AiProvider) },
      );
      setKeyStatus(status);
      toast.success("Default AI provider updated");
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSavingDefault(false);
    }
  }

  async function createProject(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!newProjectName.trim()) {
      setCreateError("Give the project a name.");
      return;
    }
    if (!newProjectWorkspace) {
      setCreateError("Select a workspace.");
      return;
    }
    setCreatingProject(true);
    setCreateError(null);
    try {
      const { project } = await apiSend<ProjectResponse>("/api/projects", "POST", {
        workspaceId: newProjectWorkspace,
        name: newProjectName.trim(),
      });
      addProjectLocal(project);
      setActiveProjectId(project.id);
      setNewProjectName("");
      setCreateOpen(false);
      toast.success(`Project “${project.name}” created`, {
        description: "Allowed origins default to this app plus localhost — tighten them below.",
      });
    } catch (caught) {
      setCreateError(errorMessage(caught));
    } finally {
      setCreatingProject(false);
    }
  }

  async function startCheckout(target: "pro" | "enterprise"): Promise<void> {
    if (!activeWorkspace) return;
    setBillingPlan(target);
    try {
      const payload = await apiSend<{ url: string }>("/api/billing/checkout", "POST", {
        workspaceId: activeWorkspace.id,
        plan: target,
      });
      if (!payload.url) {
        toast.error("Stripe did not return a checkout URL.");
        return;
      }
      window.location.assign(payload.url);
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setBillingPlan(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-72" />
        <div className="grid gap-6 xl:grid-cols-2">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="og-rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-brand-400 uppercase">
            <ShieldCheck className="size-3" /> Settings
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-mist-50">
            Project, theme, AI keys &amp; billing
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-mist-400">
            Configure the embed target for{" "}
            <span className="font-medium text-mist-200">{activeProject?.name ?? "your project"}</span>.
            Switch projects from the header to edit another one.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setCreateOpen(true)}>
          <Plus /> New project
        </Button>
      </div>

      {billingNotice ? (
        <div
          className={cn(
            "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
            billingNotice === "success"
              ? "border-brand-500/30 bg-brand-500/[0.06] text-brand-200"
              : "border-ink-600 bg-ink-900/70 text-mist-300",
          )}
        >
          {billingNotice === "success" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0" />
          )}
          <div className="flex-1 text-xs leading-relaxed">
            {billingNotice === "success"
              ? "Stripe Checkout completed. Your workspace plan is updated by the billing webhook once the subscription is confirmed."
              : "Stripe Checkout was cancelled before payment. Your current plan is unchanged."}
          </div>
          <button
            type="button"
            className="cursor-pointer text-xs text-mist-500 hover:text-mist-200"
            onClick={() => setBillingNotice(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {!activeProject ? (
        <Card className="p-10 text-center">
          <h2 className="text-base font-semibold text-mist-50">No project selected</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-mist-400">
            Create a project to configure its embed origins, widget theme, and analytics.
          </p>
          <Button className="mt-4" onClick={() => setCreateOpen(true)}>
            <Plus /> New project
          </Button>
        </Card>
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-xl border border-ink-700 bg-ink-800 text-brand-300">
                    <Globe className="size-4" />
                  </span>
                  <div>
                    <CardTitle>Project &amp; allowed origins</CardTitle>
                    <CardDescription>
                      The public key and CORS allowlist for this embed target.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="project-name">Project name</Label>
                  <Input
                    id="project-name"
                    value={projectName}
                    onChange={(event) => setProjectName(event.target.value)}
                    maxLength={80}
                  />
                </div>
                <div>
                  <Label>Public key</Label>
                  <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-950/70 px-3 py-1.5">
                    <code className="flex-1 truncate font-mono text-xs text-mist-200">
                      {activeProject.publicKey}
                    </code>
                    <CopyButton
                      value={activeProject.publicKey}
                      label="Copy"
                      variant="ghost"
                      size="sm"
                      toastMessage="Public key copied"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">
                    Safe to publish in HTML. Workspace: {activeWorkspace?.name ?? "—"} ·{" "}
                    {projects.length} project{projects.length === 1 ? "" : "s"} · updated{" "}
                    {formatRelativeDate(activeProject.updatedAt)}.
                  </p>
                </div>
                <div>
                  <Label htmlFor="allowed-origins">Allowed origins</Label>
                  <Textarea
                    id="allowed-origins"
                    value={originsText}
                    onChange={(event) => setOriginsText(event.target.value)}
                    rows={5}
                    spellCheck={false}
                    placeholder={"https://app.example.com\nhttps://*.example.com\n*"}
                    className="font-mono text-xs"
                  />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">
                    One per line. Exact origins, wildcard subdomains like{" "}
                    <code className="font-mono text-mist-300">https://*.example.com</code>, or{" "}
                    <code className="font-mono text-mist-300">*</code> for any site. The widget config
                    and event ingestion both enforce this list.
                  </p>
                </div>
                <div className="flex justify-end">
                  <Button onClick={() => void saveProject()} disabled={savingProject}>
                    {savingProject ? <Loader2 className="animate-spin" /> : <Save />}
                    Save project
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-xl border border-ink-700 bg-ink-800 text-signal-300">
                    <Layers className="size-4" />
                  </span>
                  <div>
                    <CardTitle>Workspace &amp; billing</CardTitle>
                    <CardDescription>
                      One workspace can own many embeddable projects and share AI keys.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="workspace-name">Workspace name</Label>
                  <div className="flex gap-2">
                    <Input
                      id="workspace-name"
                      value={workspaceName}
                      onChange={(event) => setWorkspaceName(event.target.value)}
                      maxLength={80}
                    />
                    <Button
                      variant="secondary"
                      onClick={() => void saveWorkspace()}
                      disabled={savingWorkspace || workspaceName.trim() === (activeWorkspace?.name ?? "")}
                    >
                      {savingWorkspace ? <Loader2 className="animate-spin" /> : <Save />}
                      Save
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl border border-ink-700/70 bg-ink-950/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-mist-300">Current plan</div>
                      <div className="mt-0.5 text-[11px] text-mist-500">
                        {activeWorkspace?.plan === "free"
                          ? "All core onboarding features included."
                          : "Enhanced limits for growing teams."}
                      </div>
                    </div>
                    <Badge variant={plan === "free" ? "neutral" : "default"}>
                      {PLAN_LABELS[plan]}
                    </Badge>
                  </div>

                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    <PlanOption
                      name="Pro"
                      plan="pro"
                      currentPlan={plan}
                      blurb="Unlimited flows, scheduled reports, and team roles."
                      loading={billingPlan === "pro"}
                      billingEnabled={billingEnabled}
                      onCheckout={(target) => void startCheckout(target)}
                    />
                    <PlanOption
                      name="Enterprise"
                      plan="enterprise"
                      currentPlan={plan}
                      blurb="SSO, audit logs, and priority support."
                      loading={billingPlan === "enterprise"}
                      billingEnabled={billingEnabled}
                      onCheckout={(target) => void startCheckout(target)}
                    />
                  </div>

                  {billingEnabled ? (
                    <p className="mt-3 text-[11px] leading-relaxed text-mist-500">
                      Upgrades open Stripe Checkout. The <code className="font-mono text-mist-400">/api/billing/webhook</code>{" "}
                      endpoint updates the plan after payment succeeds.
                    </p>
                  ) : (
                    <p className="mt-3 rounded-lg border border-ink-700/70 bg-ink-900/60 px-3 py-2.5 text-[11px] leading-relaxed text-mist-500">
                      <span className="font-medium text-mist-300">Billing is disabled.</span> Set{" "}
                      <code className="font-mono text-mist-300">FEATURE_BILLING=true</code> plus Stripe
                      keys, webhook secret, and price IDs to enable Checkout. Self-hosting is free under
                      AGPLv3.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl border border-ink-700 bg-ink-800 text-brand-300">
                  <Palette className="size-4" />
                </span>
                <div>
                  <CardTitle>Widget theme</CardTitle>
                  <CardDescription>
                    Applied to every widget surface through CSS custom properties in the Shadow DOM.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <ColorField
                    label="Primary (buttons & spotlight)"
                    value={theme.primaryColor}
                    onChange={(value) => patchTheme({ primaryColor: value })}
                  />
                  <ColorField
                    label="Accent (progress & highlights)"
                    value={theme.accentColor}
                    onChange={(value) => patchTheme({ accentColor: value })}
                  />
                  <ColorField
                    label="Card background"
                    value={theme.backgroundColor}
                    onChange={(value) => patchTheme({ backgroundColor: value })}
                  />
                  <ColorField
                    label="Text"
                    value={theme.textColor}
                    onChange={(value) => patchTheme({ textColor: value })}
                  />
                  <ColorField
                    label="Muted text"
                    value={theme.mutedTextColor}
                    onChange={(value) => patchTheme({ mutedTextColor: value })}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="theme-radius">
                      Corner radius
                      <span className="ml-1 font-mono text-[11px] text-mist-400">
                        {theme.borderRadius}px
                      </span>
                    </Label>
                    <input
                      id="theme-radius"
                      type="range"
                      min={0}
                      max={32}
                      step={1}
                      value={theme.borderRadius}
                      onChange={(event) => patchTheme({ borderRadius: Number(event.target.value) })}
                      className="h-9 w-full cursor-pointer accent-brand-500"
                    />
                    <div className="flex justify-between text-[10px] text-mist-600">
                      <span>Sharp · 0</span>
                      <span>Round · 32</span>
                    </div>
                  </div>
                  <div>
                    <Label>Font family</Label>
                    <Select
                      value={theme.fontFamily}
                      onValueChange={(value) => patchTheme({ fontFamily: value as ThemeFont })}
                    >
                      <SelectTrigger aria-label="Theme font family">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {THEME_FONTS.map((font) => (
                          <SelectItem key={font} value={font}>
                            {FONT_LABELS[font]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">
                      Non-system fonts rely on the host page or your CSP allowing them.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    variant="ghost"
                    onClick={() => setTheme({ ...DEFAULT_THEME })}
                    disabled={savingTheme}
                  >
                    Reset to defaults
                  </Button>
                  <Button onClick={() => void saveTheme()} disabled={savingTheme}>
                    {savingTheme ? <Loader2 className="animate-spin" /> : <Save />}
                    Save theme
                  </Button>
                </div>
              </div>

              <ThemePreview theme={theme} />
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl border border-signal-500/25 bg-signal-500/10 text-signal-300">
              <KeyRound className="size-4" />
            </span>
            <div>
              <CardTitle>AI provider keys (BYOK)</CardTitle>
              <CardDescription>
                Bring your own OpenAI, Anthropic, or Gemini key for “AI Generate from Snapshot”.
              </CardDescription>
            </div>
          </div>
          <Badge variant="signal">
            <ShieldCheck className="size-3" /> AES-256-GCM · write-only
          </Badge>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-xs leading-relaxed text-mist-500">
            Keys are encrypted at rest with <code className="font-mono text-mist-300">API_KEY_ENCRYPTION_KEY</code>{" "}
            before touching Postgres. They are never returned to the browser or written to logs — only
            the masked hints below come back from the API.
          </p>

          {keysLoading ? (
            <div className="grid gap-3 lg:grid-cols-3">
              {[0, 1, 2].map((item) => (
                <Skeleton key={item} className="h-48 rounded-xl" />
              ))}
            </div>
          ) : keysError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/25 bg-red-500/[0.05] px-4 py-3">
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-red-300">
                <XCircle className="mt-0.5 size-4 shrink-0" />
                <span>{keysError}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => setKeysReloadTick((tick) => tick + 1)}>
                Retry
              </Button>
            </div>
          ) : keyStatus ? (
            <>
              <div className="grid gap-3 lg:grid-cols-3">
                {keyStatus.providers.map((provider) => {
                  const configured = keyStatus.configured.find(
                    (item) => item.provider === provider,
                  );
                  const inputId = `byok-${provider}`;
                  return (
                    <div
                      key={provider}
                      className="rounded-xl border border-ink-700/70 bg-ink-950/40 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-medium text-mist-100">
                            {PROVIDER_LABELS[provider]}
                          </div>
                          <div className="mt-0.5 text-[11px] text-mist-500">
                            {PROVIDER_HINTS[provider]}
                          </div>
                        </div>
                        {configured ? (
                          <Badge variant="default">Configured</Badge>
                        ) : (
                          <Badge variant="muted">Not set</Badge>
                        )}
                      </div>

                      <div className="mt-3 flex h-8 items-center rounded-lg border border-ink-700/70 bg-ink-900/70 px-2.5 font-mono text-[11px]">
                        {configured ? (
                          <span className="text-brand-300">{configured.masked}</span>
                        ) : (
                          <span className="text-mist-600">No key stored</span>
                        )}
                      </div>

                      <div className="mt-3.5">
                        <Label htmlFor={inputId}>
                          {configured ? "Replace key" : "Add key"}
                        </Label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Input
                              id={inputId}
                              type={showKey[provider] ? "text" : "password"}
                              value={keyInputs[provider]}
                              onChange={(event) =>
                                setKeyInputs((current) => ({
                                  ...current,
                                  [provider]: event.target.value,
                                }))
                              }
                              placeholder={PROVIDER_PLACEHOLDERS[provider]}
                              autoComplete="off"
                              spellCheck={false}
                              className="pr-9 font-mono text-xs"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowKey((current) => ({
                                  ...current,
                                  [provider]: !current[provider],
                                }))
                              }
                              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-mist-500 hover:text-mist-200"
                              aria-label={showKey[provider] ? "Hide key" : "Show key"}
                              title={showKey[provider] ? "Hide key" : "Show key"}
                            >
                              {showKey[provider] ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </button>
                          </div>
                          {configured ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-mist-500 hover:bg-red-500/10 hover:text-red-300"
                              title={`Remove ${PROVIDER_LABELS[provider]} key`}
                              aria-label={`Remove ${PROVIDER_LABELS[provider]} key`}
                              disabled={savingKeys !== null}
                              onClick={() => void clearKey(provider)}
                            >
                              {savingKeys === provider ? (
                                <Loader2 className="animate-spin" />
                              ) : (
                                <Trash2 />
                              )}
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-ink-700/70 bg-ink-950/40 p-4">
                <div className="min-w-[230px]">
                  <Label>Default provider</Label>
                  <Select
                    value={keyStatus.defaultProvider ?? "auto"}
                    onValueChange={(value) => void changeDefaultProvider(value)}
                    disabled={keyStatus.configured.length === 0 || savingDefault}
                  >
                    <SelectTrigger className="w-[250px]" aria-label="Default AI provider">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Auto — first configured key</SelectItem>
                      {keyStatus.providers.map((provider) => {
                        const available = keyStatus.configured.some(
                          (item) => item.provider === provider,
                        );
                        return (
                          <SelectItem key={provider} value={provider} disabled={!available}>
                            {PROVIDER_LABELS[provider]}
                            {available ? "" : " (no key)"}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">
                    Used when AI Generate doesn&apos;t specify a provider. You can also override the
                    provider per generation in the builder.
                  </p>
                </div>
                <Button onClick={() => void saveKeys()} disabled={savingKeys !== null || !hasKeyInput}>
                  {savingKeys === "all" ? <Loader2 className="animate-spin" /> : <Save />}
                  Encrypt &amp; save keys
                </Button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-ink-700 px-4 py-8 text-center text-sm text-mist-500">
              Select a workspace to manage its AI keys.
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setCreateError(null);
            setNewProjectName("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a project</DialogTitle>
            <DialogDescription>
              Each project has its own public key, allowed origins, theme, flows, and analytics.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void createProject(event)} className="space-y-4">
            <div>
              <Label htmlFor="new-project-name">Project name</Label>
              <Input
                id="new-project-name"
                value={newProjectName}
                onChange={(event) => setNewProjectName(event.target.value)}
                placeholder="e.g. Acme Web App"
                maxLength={80}
                autoFocus
              />
            </div>
            <div>
              <Label>Workspace</Label>
              <Select
                value={newProjectWorkspace}
                onValueChange={setNewProjectWorkspace}
                disabled={workspaces.length === 0}
              >
                <SelectTrigger aria-label="Workspace">
                  <SelectValue placeholder="Select a workspace" />
                </SelectTrigger>
                <SelectContent>
                  {workspaces.map((workspace) => (
                    <SelectItem key={workspace.id} value={workspace.id}>
                      {workspace.name} · {PLAN_LABELS[workspace.plan]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="rounded-lg border border-ink-700/70 bg-ink-950/50 px-3 py-2.5 text-[11px] leading-relaxed text-mist-500">
              New projects start with the default dark theme and allowlist this app&apos;s origin plus
              localhost. You can change both right after creation.
            </p>
            {createError ? (
              <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {createError}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creatingProject}>
                {creatingProject ? <Loader2 className="animate-spin" /> : <Plus />}
                {creatingProject ? "Creating…" : "Create project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
