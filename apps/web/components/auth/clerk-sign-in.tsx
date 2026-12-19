"use client";

import { SignIn } from "@clerk/nextjs";

/** Clerk's prebuilt sign-in card, used only when AUTH_PROVIDER=clerk. */
export function ClerkSignIn() {
  return <SignIn routing="hash" fallbackRedirectUrl="/overview" signUpFallbackRedirectUrl="/overview" />;
}
