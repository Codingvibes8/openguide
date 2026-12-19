import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-brand-500/30 bg-brand-500/10 text-brand-300",
        signal: "border-signal-500/30 bg-signal-500/10 text-signal-300",
        neutral: "border-ink-600 bg-ink-800/80 text-mist-300",
        outline: "border-ink-600 bg-transparent text-mist-300",
        violet: "border-violet-400/30 bg-violet-400/10 text-violet-300",
        sky: "border-sky-400/30 bg-sky-400/10 text-sky-300",
        muted: "border-transparent bg-ink-800 text-mist-500",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
