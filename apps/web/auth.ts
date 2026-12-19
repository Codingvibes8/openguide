import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyAdminCredentials } from "./lib/admin-auth";
import { getAdminCredentials } from "./lib/env";

const secret =
  process.env.AUTH_SECRET?.trim() ||
  (process.env.NODE_ENV === "production" ? undefined : "openguide-development-auth-secret-change-me");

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
