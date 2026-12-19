"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { safeCallbackPath } from "@/lib/redirect";

export interface LoginState {
  error?: string;
}

export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = typeof formData.get("email") === "string" ? String(formData.get("email")) : "";
  const password = typeof formData.get("password") === "string" ? String(formData.get("password")) : "";
  if (!email.trim() || !password) return { error: "Enter your email and password." };

  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: safeCallbackPath(formData.get("callbackUrl")),
    });
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        error:
          error.type === "CredentialsSignin"
            ? "That email and password don't match."
            : "Sign-in failed. Check the server auth configuration.",
      };
    }
    throw error;
  }
}
