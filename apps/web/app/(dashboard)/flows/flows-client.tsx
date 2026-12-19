"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Trash2,
  Workflow,
} from "lucide-react";
import { toast } from "sonner";
import { useProject } from "@/components/providers/project-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { apiFetch, apiSend, errorMessage } from "@/lib/api-client";
import {
  FLOW_TYPE_LABELS,
  type FlowResponse,
  type FlowStatus,
  type FlowSummary,
  type FlowType,
  type FlowsResponse,
} from "@/lib/client-types";
import { formatRelativeDate } from "@/lib/utils";

const TYPE_TONE: Record<FlowType, "default" | "signal" | "sky" | "violet"> = {
  tour: "default",
  checklist: "signal",
  tooltip: "sky",
  banner: "violet",
};

const TYPE_ICON: Record<FlowType, typeof Rocket> = {
  tour: Rocket,
  checklist: CheckCircle2,
  tooltip: Sparkles,
  banner: Activity,
};

const TYPE_HINT: Record<FlowType, string> = {
  tour: "Spotlight walkthrough with step-by-step popovers",
  checklist: "Persistent activation checklist with click-to-complete items",
  tooltip: "Contextual callout anchored to a single element",
  banner: "Announcement bar pinned to the top of the page",
};

interface CreateForm {
  name: string;
  type: FlowType;
  urlPattern: string;
}

const EMPTY_FORM: CreateForm = { name: "", type: "tour", urlPattern: "/*" };

export function FlowsClient() {
  const router = useRouter();
  const {
    activeProject,
    activeProjectId,
    loading: projectsLoading,
    error: projectsError,
  } = useProject();

  const [flows, setFlows] = useState<FlowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | FlowType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | FlowStatus>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<FlowSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (projectsLoading) return;
    if (!activeProjectId) {
      setFlows([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const payload = await apiFetch<FlowsResponse>(`/api/flows?projectId=${activeProjectId}`);
        if (!cancelled) {
          setFlows(payload.flows);
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) setError(errorMessage(caught));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, projectsLoading]);

  useEffect(() => {
    if (projectsLoading || !activeProjectId) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("create") === "1") {
      setCreateOpen(true);
      params.delete("create");
      const query = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    }
  }, [projectsLoading, activeProjectId]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return flows.filter((flow) => {
      if (typeFilter !== "all" && flow.type !== typeFilter) return false;
      if (statusFilter !== "all" && flow.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        flow.name.toLowerCase().includes(needle) ||
        flow.urlPattern.toLowerCase().includes(needle) ||
        flow.steps.some((step) => step.cssSelector.toLowerCase().includes(needle))
      );
    });
  }, [flows, search, typeFilter, statusFilter]);

  async function togglePublished(flow: FlowSummary, published: boolean): Promise<void> {
    const nextStatus: FlowStatus = published ? "published" : "draft";
    setBusyId(flow.id);
    setFlows((current) =>
      current.map((item) => (item.id === flow.id ? { ...item, status: nextStatus } : item)),
    );
    try {
      await apiSend<FlowResponse>(`/api/flows/${flow.id}`, "PATCH", { status: nextStatus });
      toast.success(
        published ? `“${flow.name}” is live` : `“${flow.name}” moved back to draft`,
        {
          description: published
            ? "The widget will serve this flow to matching visitors."
            : "Draft flows are hidden from the widget config.",
        },
      );
    } catch (caught) {
      setFlows((current) =>
        current.map((item) => (item.id === flow.id ? { ...item, status: flow.status } : item)),
      );
      toast.error(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!activeProjectId) return;
    if (!form.name.trim()) {
      setFormError("Give the flow a name.");
      return;
    }
    if (!form.urlPattern.trim()) {
      setFormError("Add a URL pattern such as /app/* or *.");
      return;
    }
    setCreating(true);
    setFormError(null);
    try {
      const payload = await apiSend<FlowResponse>("/api/flows", "POST", {
        projectId: activeProjectId,
        name: form.name.trim(),
        type: form.type,
        urlPattern: form.urlPattern.trim(),
        targetingRules: {},
        status: "draft",
      });
      toast.success("Flow created", { description: "Add your first step in the visual builder." });
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      router.push(`/builder/${payload.flow.id}`);
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(): Promise<void> {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiSend(`/api/flows/${deleteTarget.id}`, "DELETE");
      setFlows((current) => current.filter((flow) => flow.id !== deleteTarget.id));
      toast.success(`Deleted “${deleteTarget.name}”`);
      setDeleteTarget(null);
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setDeleting(false);
    }
  }

  const publishedCount = flows.filter((flow) => flow.status === "published").length;

  return (
    <div className="space-y-6">
      <div className="og-rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-brand-400 uppercase">
            <Workflow className="size-3" /> Flows
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-mist-50">
            Tours, checklists, tooltips &amp; banners
          </h1>
          <p className="mt-1.5 text-sm text-mist-400">
            {activeProject
              ? `${flows.length} flow${flows.length === 1 ? "" : "s"} in ${activeProject.name} · ${publishedCount} published`
              : "Select a project to manage its flows."}
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} disabled={!activeProjectId || loading}>
          <Plus /> New flow
        </Button>
      </div>

      {projectsError ? (
        <p className="rounded-xl border border-red-500/25 bg-red-500/[0.05] px-4 py-3 text-sm text-red-300">
          {projectsError}
        </p>
      ) : null}

      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mist-600" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search flows, URL patterns, selectors…"
            className="pl-9"
            aria-label="Search flows"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value as "all" | FlowType)}>
            <SelectTrigger className="w-[140px]" aria-label="Filter by type">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="tour">Tour</SelectItem>
              <SelectItem value="checklist">Checklist</SelectItem>
              <SelectItem value="tooltip">Tooltip</SelectItem>
              <SelectItem value="banner">Banner</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(value) => setStatusFilter(value as "all" | FlowStatus)}
          >
            <SelectTrigger className="w-[140px]" aria-label="Filter by status">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      {error ? (
        <p className="rounded-xl border border-red-500/25 bg-red-500/[0.05] px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {projectsLoading || loading ? (
        <div className="grid gap-3">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-[92px] rounded-2xl" />
          ))}
        </div>
      ) : !activeProjectId ? (
        <Card className="p-10 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-500/10 text-brand-300">
            <Workflow className="size-5" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-mist-50">No project yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-mist-400">
            Create a project in Settings before adding flows.
          </p>
          <Button asChild className="mt-4">
            <Link href="/settings">Open Settings</Link>
          </Button>
        </Card>
      ) : flows.length === 0 ? (
        <Card className="p-10 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-500/10 text-brand-300">
            <Rocket className="size-5" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-mist-50">Create your first flow</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-mist-400">
            A flow is a sequence of steps shown to visitors matching a URL pattern and optional traits.
          </p>
          <Button className="mt-4" onClick={() => setCreateOpen(true)}>
            <Plus /> New flow
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <Search className="mx-auto size-5 text-mist-600" />
          <h2 className="mt-3 text-base font-semibold text-mist-50">No flows match those filters</h2>
          <p className="mt-1 text-sm text-mist-400">Try clearing the search or switching filters.</p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => {
              setSearch("");
              setTypeFilter("all");
              setStatusFilter("all");
            }}
          >
            Clear filters
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filtered.map((flow) => {
            const Icon = TYPE_ICON[flow.type];
            const published = flow.status === "published";
            return (
              <Card
                key={flow.id}
                className="group flex flex-col gap-4 p-4 transition-colors hover:border-ink-600 sm:flex-row sm:items-center sm:p-5"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border border-ink-700 bg-ink-950 text-brand-300">
                    <Icon className="size-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/builder/${flow.id}`}
                        className="truncate text-[15px] font-semibold tracking-tight text-mist-50 hover:text-brand-200"
                      >
                        {flow.name}
                      </Link>
                      <Badge variant={TYPE_TONE[flow.type]}>{FLOW_TYPE_LABELS[flow.type]}</Badge>
                      <Badge variant={published ? "default" : "muted"}>
                        {published ? "Published" : "Draft"}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs text-mist-500">{TYPE_HINT[flow.type]}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-mist-500">
                      <span className="font-mono text-mist-400">{flow.urlPattern}</span>
                      <span>
                        {flow.steps.length} step{flow.steps.length === 1 ? "" : "s"}
                      </span>
                      {flow.targetingRules.all && flow.targetingRules.all.length > 0 ? (
                        <span>{flow.targetingRules.all.length} targeting rule(s)</span>
                      ) : null}
                      <span>Updated {formatRelativeDate(flow.updatedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <label className="mr-1 flex cursor-pointer items-center gap-2 text-[11px] text-mist-400">
                    <Switch
                      checked={published}
                      disabled={busyId === flow.id}
                      onCheckedChange={(checked) => void togglePublished(flow, checked)}
                      aria-label={`Publish ${flow.name}`}
                    />
                    {published ? "Live" : "Draft"}
                  </label>
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/builder/${flow.id}`}>
                      <Pencil /> Edit
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="iconSm" className="text-mist-400" title="Analytics">
                    <Link href={`/analytics?flowId=${flow.id}`} aria-label={`Analytics for ${flow.name}`}>
                      <BarChart3 />
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconSm"
                    className="text-mist-500 hover:bg-red-500/10 hover:text-red-300"
                    title="Delete flow"
                    aria-label={`Delete ${flow.name}`}
                    onClick={() => setDeleteTarget(flow)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setFormError(null);
            setForm(EMPTY_FORM);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a flow</DialogTitle>
            <DialogDescription>
              Choose how it should appear. You&apos;ll add and order steps next in the builder.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void handleCreate(event)} className="space-y-4">
            <div>
              <Label htmlFor="flow-name">Flow name</Label>
              <Input
                id="flow-name"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="e.g. Activation tour"
                maxLength={100}
                autoFocus
              />
            </div>
            <div>
              <Label>Flow type</Label>
              <Select
                value={form.type}
                onValueChange={(value) => setForm((current) => ({ ...current, type: value as FlowType }))}
              >
                <SelectTrigger aria-label="Flow type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["tour", "checklist", "tooltip", "banner"] as const).map((type) => (
                    <SelectItem key={type} value={type}>
                      {FLOW_TYPE_LABELS[type]} — {TYPE_HINT[type].split(" with ")[0]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">{TYPE_HINT[form.type]}</p>
            </div>
            <div>
              <Label htmlFor="flow-pattern">URL pattern</Label>
              <Input
                id="flow-pattern"
                value={form.urlPattern}
                onChange={(event) =>
                  setForm((current) => ({ ...current, urlPattern: event.target.value }))
                }
                placeholder="/app/* or *"
                className="font-mono text-xs"
                maxLength={200}
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">
                Glob matching the page path + query. Use <code className="font-mono">*</code> to match
                every page and <code className="font-mono">/app/*</code> for a section.
              </p>
            </div>
            {formError ? (
              <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {formError}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating || !activeProjectId}>
                {creating ? <Loader2 className="animate-spin" /> : <Plus />}
                {creating ? "Creating…" : "Create & open builder"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => (!open ? setDeleteTarget(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{deleteTarget?.name}”?</DialogTitle>
            <DialogDescription>
              This permanently removes the flow, its {deleteTarget?.steps.length ?? 0} step
              {deleteTarget?.steps.length === 1 ? "" : "s"}, and their analytics events. This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Keep flow
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void handleDelete()}>
              {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
              {deleting ? "Deleting…" : "Delete permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
