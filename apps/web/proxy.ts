import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { isClerkEnabled } from "@/lib/env";

const PROTECTED_PREFIXES = ["/overview", "/flows", "/builder", "/analytics", "/settings"];

function isProtectedPage(pathname: string): boolean {
  if (pathname === "/") return true;
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function hasAuthjsSessionCookie(request: NextRequest): boolean {
  return Boolean(
    request.cookies.get("authjs.session-token")?.value ||
      request.cookies.get("__Secure-authjs.session-token")?.value,
  );
}

/**
 * Optimistic auth gate for dashboard pages. Secure checks still run in the
 * dashboard layout (`getSessionUser`) and in every API route (`requireApiUser`).
 *
 * - Auth.js mode: redirects to /login when the session cookie is absent.
 * - Clerk mode: delegates to `clerkMiddleware()` and protects dashboard routes.
 */
export async function proxy(request: NextRequest, event: NextFetchEvent): Promise<Response> {
  const { pathname, search } = request.nextUrl;

  if (isClerkEnabled()) {
    const { clerkMiddleware } = await import("@clerk/nextjs/server");
    const handler = clerkMiddleware(async (auth, req) => {
      if (isProtectedPage(req.nextUrl.pathname)) await auth.protect();
    });
    const response = await handler(request, event);
    return response ?? NextResponse.next();
  }

  if (isProtectedPage(pathname) && !hasAuthjsSessionCookie(request)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/login" && hasAuthjsSessionCookie(request)) {
    return NextResponse.redirect(new URL("/overview", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|og\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|xml|woff2?)$).*)",
  ],
};
