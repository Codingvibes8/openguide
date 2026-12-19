import * as React from "react";
import { cn } from "@/lib/utils";

export const inputClassName =
  "flex h-9 w-full min-w-0 rounded-lg border border-ink-600 bg-ink-950/70 px-3 py-1 text-sm text-mist-50 placeholder:text-mist-600 transition-colors outline-none focus-visible:border-brand-500/70 focus-visible:ring-2 focus-visible:ring-brand-400/20 disabled:cursor-not-allowed disabled:opacity-50";

export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return <input type={type} className={cn(inputClassName, className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(inputClassName, "h-auto min-h-24 resize-y py-2 leading-relaxed", className)}
      {...props}
    />
  );
}
