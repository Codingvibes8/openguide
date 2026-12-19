import { randomBytes } from "node:crypto";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyAdminCredentials } from "./lib/admin-auth";
import { getAdminCredentials } from "./lib/env";

/**
 * Auth.js v5 (NextAuth) configuration for the self-hosted single-admin mode.
 * Set AUTH_SECRET in production. When it is missing in a production build we
 * fall back to a random per-process secret so the build and public pages never
 * crash; sign-in sessions will not survive a restart until AUTH_SECRET is set.
 */
const secret =
  process.env.AUTH_SECRET?.trim() ||
  process.env.NEXTAUTH_SECRET?.trim() ||
  (process.env.NODE_ENV === "production"
    ? randomBytes(32).toString("hex")
    : "openguide-development-auth-secret-change-me");

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret,
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "Admin",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = typeof credentials?.email === "string" ? credentials.email : "";
        const password = typeof credentials?.password === "string" ? credentials.password : "";
        if (!verifyAdminCredentials(email, password, getAdminCredentials())) return null;
        return { id: "admin", email: email.trim().toLowerCase(), name: "Admin" };
      },
    }),
  ],
});
