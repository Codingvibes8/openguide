"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";

export function CopyButton({
  value,
  label = "Copy",
  toastMessage = "Copied to clipboard",
  variant = "secondary",
  size = "sm",
  className,
}: {
  value: string;
  label?: string;
  toastMessage?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy(): Promise<void> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const area = document.createElement("textarea");
        area.value = value;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      setCopied(true);
      toast.success(toastMessage);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy automatically. Select the text and copy manually.");
    }
  }

  return (
    <Button type="button" variant={variant} size={size} className={className} onClick={() => void copy()}>
      {copied ? <Check className="text-brand-400" /> : <Copy />}
      {label}
    </Button>
  );
}
