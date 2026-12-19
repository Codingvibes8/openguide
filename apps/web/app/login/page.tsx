import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  Compass,
  Database,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { ClerkSignIn } from "@/components/auth/clerk-sign-in";
import { LoginForm } from "@/components/auth/login-form";
import { Card } from "@/components/ui/card";
import { getAdminCredentials, isClerkEnabled } from "@/lib/env";
import { safeCallbackPath } from "@/lib/redirect";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const HIGHLIGHTS = [
  {
    icon: Zap,
    title: "12 KB Shadow DOM widget",
    body: "Tours, checklists, tooltips, and announcements in one embeddable script with zero CSS bleed.",
  },
  {
    icon: MousePointerClick,
    title: "Visual builder + BYOK AI",
    body: "Point and click resilient selectors, or turn a sanitized page snapshot into validated steps.",
  },
  {
    icon: ShieldCheck,
    title: "Private by default",
    body: "Self-host on your own Postgres. Visitor IDs are HMAC-hashed before they touch SQL.",
  },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}) {
  const user = await getSessionUser();
  if (user) redirect("/overview");

  const params = await searchParams;
  const callbackUrl = safeCallbackPath(
    typeof params.callbackUrl === "string" ? params.callbackUrl : undefined,
  );
  const clerkEnabled = isClerkEnabled();
  const creds = getAdminCredentials();
  const showDemoHint =
    process.env.NODE_ENV !== "production" &&
    creds.email === "admin@openguide.local" &&
    creds.password === "openguide-demo";

  return (
    <main className="relative isolate flex min-h-screen flex-col overflow-hidden">
      <div
        aria-hidden
        className="og-grid-bg pointer-events-none absolute inset-0 -z-10 opacity-40 [mask-image:radial-gradient(ellipse_75%_60%_at_50%_35%,black,transparent)]"
      />
      <div className="mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-10 sm:px-8 lg:py-16">
        <div className="grid w-full items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <section className="og-rise">
            <div className="mb-7 inline-flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-500 text-ink-950 shadow-[0_12px_32px_-10px_rgba(16,185,129,0.8)]">
                <Compass className="size-5" strokeWidth={2.4} />
              </span>
              <div className="leading-none">
                <div className="text-[15px] font-semibold tracking-tight text-mist-50">OpenGuide</div>
                <div className="mt-1 text-[10px] font-medium tracking-[0.22em] text-mist-500 uppercase">
                  Self-hosted onboarding
                </div>
              </div>
            </div>

            <p className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-ink-700 bg-ink-900/70 px-3 py-1 text-[11px] font-medium tracking-wide text-mist-300">
              <span className="size-1.5 rounded-full bg-brand-400" />
              Open source · AGPLv3 · WalkMe &amp; Userpilot alternative
            </p>

            <h1 className="max-w-xl text-4xl leading-[1.05] font-semibold tracking-[-0.035em] text-mist-50 sm:text-5xl">
              Onboarding that ships{" "}
              <span className="bg-gradient-to-r from-brand-300 via-brand-400 to-signal-300 bg-clip-text text-transparent">
                inside your product.
              </span>
            </h1>
            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-mist-400">
              Build product tours, activation checklists, contextual tooltips, and announcements — then
              embed them with a single script tag and watch every step in your own analytics.
            </p>

            <ul className="mt-9 grid gap-4">
              {HIGHLIGHTS.map((item) => (
                <li key={item.title} className="flex gap-3.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-ink-700 bg-ink-900 text-brand-300">
                    <item.icon className="size-4" />
                  </span>
                  <div>
                    <div className="text-sm font-medium text-mist-100">{item.title}</div>
                    <div className="mt-0.5 max-w-md text-[13px] leading-relaxed text-mist-500">
                      {item.body}
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-mist-500">
              <span className="inline-flex items-center gap-1.5">
                <Database className="size-3.5 text-mist-500" /> Postgres + Drizzle · 5 tables
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-signal-400" /> OpenAI · Anthropic · Gemini
              </span>
              <Link
                href="/demo"
                className="inline-flex items-center gap-1 text-brand-300 underline-offset-4 hover:underline"
              >
                Explore the live demo <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
          </section>

          <section className="og-rise" style={{ animationDelay: "80ms" }}>
            <Card className="relative mx-auto w-full max-w-md overflow-hidden p-7 sm:p-8">
              <div
                aria-hidden
                className="pointer-events-none absolute -top-24 -right-16 size-56 rounded-full bg-brand-500/10 blur-3xl"
              />
              <div className="relative">
                <div className="mb-6">
                  <h2 className="text-xl font-semibold tracking-tight text-mist-50">
                    {clerkEnabled ? "Sign in with Clerk" : "Sign in to your workspace"}
                  </h2>
                  <p className="mt-1 text-sm text-mist-400">
                    {clerkEnabled
                      ? "This deployment uses Clerk for authentication."
                      : "Use the self-hosted admin account configured on the server."}
                  </p>
                </div>

                {clerkEnabled ? (
                  <div className="flex justify-center">
                    <ClerkSignIn />
                  </div>
                ) : (
                  <LoginForm callbackUrl={callbackUrl} showDemoHint={showDemoHint} />
                )}

                <div className="mt-6 border-t border-ink-700/70 pt-4 text-[11px] leading-relaxed text-mist-500">
                  {clerkEnabled
                    ? "Switch back to the built-in admin login by setting AUTH_PROVIDER=authjs."
                    : "Auth.js credentials session · switch to Clerk with AUTH_PROVIDER=clerk."}
                </div>
              </div>
            </Card>
          </section>
        </div>
      </div>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-5 pb-6 text-[11px] text-mist-600 sm:px-8">
        <span>OpenGuide · AGPL-3.0-or-later</span>
        <span>Self-hostable product tours, checklists &amp; in-app guidance</span>
      </footer>
    </main>
  );
}
