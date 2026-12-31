import { NextRequest, NextResponse } from "next/server";
import { validateRequestOrigin } from "@/app/lib/security";

const PROTECTED_PAGE_PREFIXES = [
  "/super-admin",
  "/admin",
  "/mentor",
  "/student",
];

function isProtectedPage(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. CSRF / Trusted-Origin validation on state-changing API requests
  if (pathname.startsWith("/api/")) {
    const method = req.method.toUpperCase();
    if (method === "OPTIONS") {
      // Same-origin only CORS: do not emit wildcard Access-Control-Allow-Origin
      return new NextResponse(null, { status: 204 });
    }

    const originCheck = validateRequestOrigin(req);
    if (!originCheck.valid) {
      return NextResponse.json(
        { success: false, error: originCheck.reason || "Untrusted request origin." },
        { status: 403 }
      );
    }

    return NextResponse.next();
  }

  // 2. Fast cookie-presence redirect for protected page portals
  // (Full DB session validation, role authorization & college scoping run in server layouts/routes.)
  if (isProtectedPage(pathname)) {
    const sessionToken = req.cookies.get("session")?.value;
    if (!sessionToken) {
      const loginUrl = new URL("/login", req.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/super-admin/:path*",
    "/admin/:path*",
    "/mentor/:path*",
    "/student/:path*",
    "/api/:path*",
  ],
};
