"use client";

import { useActionState } from "react";
import { Loader2, LogIn } from "lucide-react";
import { loginAction, type LoginState } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const INITIAL_STATE: LoginState = {};

export function LoginForm({
  callbackUrl,
  showDemoHint,
}: {
  callbackUrl: string;
  showDemoHint: boolean;
}) {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL_STATE);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <div>
        <Label htmlFor="email">Admin email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="admin@openguide.local"
          required
          disabled={pending}
        />
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••••••"
          required
          disabled={pending}
        />
      </div>

      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300"
        >
          {state.error}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <LogIn />}
        {pending ? "Signing in…" : "Sign in to dashboard"}
      </Button>

      {showDemoHint ? (
        <p className="rounded-lg border border-signal-500/25 bg-signal-500/5 px-3 py-2.5 text-xs leading-relaxed text-mist-400">
          <span className="font-medium text-signal-300">Local development defaults:</span>{" "}
          <code className="font-mono text-mist-200">admin@openguide.local</code> /{" "}
          <code className="font-mono text-mist-200">openguide-demo</code>. Override with{" "}
          <code className="font-mono text-mist-300">ADMIN_EMAIL</code> and{" "}
          <code className="font-mono text-mist-300">ADMIN_PASSWORD</code>.
        </p>
      ) : null}
    </form>
  );
}
