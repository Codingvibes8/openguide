"use client";

import { LogOut } from "lucide-react";
import { useClerk } from "@clerk/nextjs";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

export function ClerkSignOut({ className }: { className?: string }) {
  const { signOut } = useClerk();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        void signOut({ redirectUrl: "/login" });
      }}
    >
      <LogOut />
      Sign out
    </button>
  );
}

export function ClerkSignOutMenuItem() {
  const { signOut } = useClerk();
  return (
    <DropdownMenuItem
      onSelect={() => {
        void signOut({ redirectUrl: "/login" });
      }}
    >
      <LogOut />
      Sign out
    </DropdownMenuItem>
  );
}
