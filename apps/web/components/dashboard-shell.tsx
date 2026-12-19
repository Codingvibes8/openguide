"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Check,
  ChevronDown,
  Compass,
  ExternalLink,
  LayoutDashboard,
  Plus,
  Settings,
  Workflow,
} from "lucide-react";
import { AuthjsSignOut, AuthjsSignOutMenuItem } from "@/components/auth/authjs-sign-out";
import { ClerkSignOut, ClerkSignOutMenuItem } from "@/components/auth/clerk-sign-out";
import { useProject } from "@/components/providers/project-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProjectSummary, WorkspaceSummary } from "@/lib/client-types";
import { cn } from "@/lib/utils";

interface DashboardShellProps {
  user: { name: string; email: string };
  authProvider: "authjs" | "clerk";
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard, match: ["/overview"] },
  { href: "/flows", label: "Flows", icon: Workflow, match: ["/flows", "/builder"] },
  { href: "/analytics", label: "Analytics", icon: BarChart3, match: ["/analytics"] },
  { href: "/settings", label: "Settings", icon: Settings, match: ["/settings"] },
] as const;

function isActive(pathname: string, match: readonly string[]): boolean {
  return match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function pageTitle(pathname: string): string {
  if (pathname.startsWith("/builder")) return "Visual builder";
  if (pathname.startsWith("/overview")) return "Overview";
  if (pathname.startsWith("/flows")) return "Flows";
  if (pathname.startsWith("/analytics")) return "Analytics";
  if (pathname.startsWith("/settings")) return "Settings";
  return "Dashboard";
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/overview" className="group flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-brand-500 text-ink-950 shadow-[0_10px_28px_-10px_rgba(16,185,129,0.85)] transition-transform group-hover:scale-105">
        <Compass className="size-[18px]" strokeWidth={2.4} />
      </span>
      {compact ? null : (
        <span className="leading-none">
          <span className="block text-[15px] font-semibold tracking-tight text-mist-50">OpenGuide</span>
          <span className="mt-1 block text-[9px] font-medium tracking-[0.2em] text-mist-500 uppercase">
            Self-hosted
          </span>
        </span>
      )}
    </Link>
  );
}

function ProjectSwitcher() {
  const {
    projects,
    workspaces,
    activeProject,
    activeWorkspace,
    setActiveProjectId,
    loading,
  } = useProject();

  if (loading) return <Skeleton className="h-9 w-40" />;

  if (!activeProject) {
    return (
      <Button asChild variant="outline" size="sm">
        <Link href="/settings">
          <Plus /> Create a project
        </Link>
      </Button>
    );
  }

  const initial = activeProject.name.slice(0, 1).toUpperCase() || "P";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-9 max-w-[15rem] cursor-pointer items-center gap-2.5 rounded-lg border border-ink-700 bg-ink-900/80 pr-2.5 pl-1.5 text-left transition-colors outline-none hover:border-ink-600 hover:bg-ink-800 focus-visible:ring-2 focus-visible:ring-brand-400/50"
          aria-label="Switch project"
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-500/15 text-[11px] font-semibold text-brand-300">
            {initial}
          </span>
          <span className="hidden min-w-0 leading-tight sm:block">
            <span className="block max-w-[150px] truncate text-xs font-medium text-mist-100">
              {activeProject.name}
            </span>
            <span className="block max-w-[150px] truncate text-[10px] text-mist-500">
              {activeWorkspace?.name ?? "Workspace"}
            </span>
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-mist-500" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel>Switch project</DropdownMenuLabel>
        {projects.map((project) => {
          const workspace = workspaces.find((item) => item.id === project.workspaceId);
          return (
            <DropdownMenuItem
              key={project.id}
              onSelect={() => setActiveProjectId(project.id)}
              className="items-start gap-2.5 py-2"
            >
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-500/15 text-[11px] font-semibold text-brand-300">
                {project.name.slice(0, 1).toUpperCase() || "P"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-mist-100">{project.name}</span>
                <span className="mt-0.5 block truncate font-mono text-[10px] text-mist-500">
                  {workspace?.name ?? "Workspace"} · {project.publicKey}
                </span>
              </span>
              {project.id === activeProject.id ? (
                <Check className="mt-1 size-4 shrink-0 text-brand-400" />
              ) : null}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Plus /> New project in Settings
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ user, authProvider }: { user: DashboardShellProps["user"]; authProvider: DashboardShellProps["authProvider"] }) {
  const initial = (user.name || user.email || "A").slice(0, 1).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-transparent px-1.5 transition-colors outline-none hover:border-ink-700 hover:bg-ink-900 focus-visible:ring-2 focus-visible:ring-brand-400/50"
          aria-label="Account menu"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-signal-400 to-signal-600 text-[11px] font-bold text-ink-950">
            {initial}
          </span>
          <span className="hidden max-w-[110px] truncate text-xs font-medium text-mist-300 md:block">
            {user.name}
          </span>
          <ChevronDown className="hidden size-3.5 text-mist-500 md:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <div className="px-2 py-2">
          <div className="truncate text-sm font-medium text-mist-100">{user.name}</div>
          <div className="mt-0.5 truncate text-xs text-mist-500">{user.email || "Signed in"}</div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/demo" target="_blank">
            <ExternalLink /> Open live demo
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {authProvider === "clerk" ? <ClerkSignOutMenuItem /> : <AuthjsSignOutMenuItem />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarNav({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="grid gap-1">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.match);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-brand-500/25 bg-brand-500/10 text-brand-200"
                : "border-transparent text-mist-400 hover:bg-ink-800/70 hover:text-mist-100",
            )}
          >
            <item.icon className={cn("size-4", active ? "text-brand-300" : "text-mist-500")} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function DashboardShell({ user, authProvider, children }: DashboardShellProps) {
  const pathname = usePathname();
  const { workspaces, activeWorkspace, loading } = useProject();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const workspace = activeWorkspace ?? workspaces[0] ?? null;
  const signOutClass =
    "flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs text-mist-400 transition-colors hover:bg-ink-800 hover:text-mist-100 [&_svg]:size-3.5";

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-ink-800/80 bg-ink-950/70 backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center border-b border-ink-800/80 px-5">
          <BrandMark />
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          <div className="mb-2 px-3 text-[10px] font-semibold tracking-[0.18em] text-mist-600 uppercase">
            Workspace
          </div>
          <SidebarNav pathname={pathname} />

          <div className="mt-7 rounded-xl border border-ink-700/70 bg-ink-900/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-mist-200">Current project</span>
              {loading ? null : <Badge variant="neutral">{workspace?.plan ?? "free"}</Badge>}
            </div>
            <div className="mt-2 truncate text-sm font-semibold text-mist-50">
              {loading ? "Loading…" : (workspace?.name ?? "No workspace yet")}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-mist-500">
              Use the project switcher in the header to move between embed targets.
            </p>
            <Link
              href="/settings"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-brand-300 hover:underline"
            >
              <Settings className="size-3" /> Workspace settings
            </Link>
          </div>

          <div className="mt-4 rounded-xl border border-brand-500/20 bg-brand-500/[0.04] p-3.5">
            <div className="flex items-center gap-2 text-[11px] font-medium text-brand-200">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-400 opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-brand-400" />
              </span>
              Widget budget healthy
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">
              og.js ships at <span className="font-mono text-mist-300">12.1 KB</span> gzip — under the{" "}
              <span className="font-mono text-mist-300">15 KB</span> ceiling.
            </p>
          </div>
        </div>

        <div className="border-t border-ink-800/80 px-3 py-4">
          <a
            href="/demo"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-mist-300 transition-colors hover:bg-ink-800 hover:text-mist-50"
          >
            <span className="inline-flex items-center gap-2">
              <ExternalLink className="size-3.5 text-mist-500" /> Open live demo
            </span>
            <span className="font-mono text-[10px] text-mist-600">/demo</span>
          </a>
          <div className="mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-signal-400 to-signal-600 text-[11px] font-bold text-ink-950">
              {(user.name || user.email || "A").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-xs font-medium text-mist-200">{user.name}</div>
              <div className="truncate text-[10px] text-mist-500">{user.email || "Self-hosted admin"}</div>
            </div>
            {authProvider === "clerk" ? (
              <ClerkSignOut className="flex cursor-pointer items-center gap-1 rounded-md p-1.5 text-mist-500 transition-colors hover:bg-ink-800 hover:text-mist-100 [&_svg]:size-3.5" />
            ) : (
              <AuthjsSignOut className="flex cursor-pointer items-center gap-1 rounded-md p-1.5 text-mist-500 transition-colors hover:bg-ink-800 hover:text-mist-100 [&_svg]:size-3.5" />
            )}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-ink-800/80 bg-ink-950/80 px-4 backdrop-blur-xl lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="lg:hidden">
              <BrandMark compact />
            </div>
            <div className="hidden items-center gap-2 text-sm lg:flex">
              <span className="font-medium text-mist-400">OpenGuide</span>
              <span className="text-mist-600">/</span>
              <span className="font-medium text-mist-100">{pageTitle(pathname)}</span>
            </div>
            <button
              type="button"
              className="cursor-pointer rounded-lg border border-ink-700 px-2.5 py-1.5 text-xs text-mist-300 hover:bg-ink-800 lg:hidden"
              onClick={() => setMobileNavOpen((open) => !open)}
              aria-expanded={mobileNavOpen}
              aria-label="Toggle navigation"
            >
              Menu
            </button>
          </div>

          <div className="flex items-center gap-2">
            <ProjectSwitcher />
            <UserMenu user={user} authProvider={authProvider} />
          </div>
        </header>

        {mobileNavOpen ? (
          <div className="border-b border-ink-800/80 bg-ink-950/95 px-4 py-3 lg:hidden">
            <SidebarNav pathname={pathname} onNavigate={() => setMobileNavOpen(false)} />
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center justify-between gap-2 px-4 pb-5 text-[11px] text-mist-600 lg:px-8">
          <span>OpenGuide · self-hosted onboarding platform</span>
          <span className="font-mono">AGPL-3.0-or-later · v0.1.0</span>
        </footer>
      </div>
    </div>
  );
}
