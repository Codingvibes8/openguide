"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-brand-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-brand-500 text-ink-950 shadow-[0_0_0_1px_rgba(16,185,129,0.35),0_10px_30px_-14px_rgba(16,185,129,0.8)] hover:bg-brand-400",
        secondary:
          "border border-ink-600 bg-ink-700 text-mist-100 hover:border-ink-500 hover:bg-ink-600",
        outline:
          "border border-ink-600 bg-transparent text-mist-100 hover:border-ink-500 hover:bg-ink-800",
        ghost: "text-mist-300 hover:bg-ink-800 hover:text-mist-50",
        destructive: "bg-red-500/90 text-white hover:bg-red-500",
        signal:
          "bg-signal-500 text-ink-950 shadow-[0_10px_30px_-14px_rgba(245,158,11,0.8)] hover:bg-signal-400",
        link: "text-brand-300 underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        default: "h-9 px-4",
        lg: "h-10 px-5",
        icon: "size-9",
        iconSm: "size-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = "button", ...props }, ref) => {
    if (asChild) {
      return <Slot ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
    }
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
