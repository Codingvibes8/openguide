import { auth as authjsAuth } from "@/auth";
import { isClerkEnabled } from "./env";
import { ApiError } from "./errors";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

interface SessionShape {
  user?: {
    id?: string;
    email?: string | null;
    name?: string | null;
  };
}

/**
 * Resolve the signed-in user for either Auth.js (default, self-hosted admin)
 * or Clerk (`AUTH_PROVIDER=clerk`). Returns null when unauthenticated.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (isClerkEnabled()) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const result = await auth();
      const userId = result.userId;
      if (!userId) return null;
      return { id: userId, email: "", name: "Clerk user" };
    } catch {
      return null;
    }
  }
  const session = (await authjsAuth()) as SessionShape | null;
  const user = session?.user;
  if (!user) return null;
  return {
    id: user.id ?? user.email ?? "admin",
    email: user.email ?? "",
    name: user.name ?? "Admin",
  };
}

/** For API routes: returns the user or throws a 401 ApiError. */
export async function requireApiUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return user;
}
