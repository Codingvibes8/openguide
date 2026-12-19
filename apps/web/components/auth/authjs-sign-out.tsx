"use client";

import { LogOut } from "lucide-react";
import { signOut } from "next-auth/react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

export function AuthjsSignOut({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        void signOut({ redirectTo: "/login" });
      }}
    >
      <LogOut />
      Sign out
    </button>
  );
}

export function AuthjsSignOutMenuItem() {
  return (
    <DropdownMenuItem
      onSelect={() => {
        void signOut({ redirectTo: "/login" });
      }}
    >
      <LogOut />
      Sign out
    </DropdownMenuItem>
  );
}
