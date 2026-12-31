import crypto from "crypto";
import type { SessionUser } from "@/app/lib/auth";

export type AppRole = "SUPER_ADMIN" | "ADMIN" | "MENTOR" | "STUDENT";

/**
 * Constant-time string comparison to avoid timing side-channels on secrets.
 */
export function safeTimingEqual(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    // Compare against itself to keep timing roughly constant before returning false
    crypto.timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Checks whether the Content-Length header exceeds the configured limit.
 * Call before parsing large JSON or multipart bodies.
 */
export function checkContentLength(
  req: Request,
  maxBytes: number
): { ok: true } | { ok: false; response: Response } {
  const header = req.headers.get("content-length");
  if (!header) return { ok: true };
  const parsed = Number(header);
  if (Number.isFinite(parsed) && parsed > maxBytes) {
    return {
      ok: false,
      response: Response.json(
        { success: false, error: "Request payload exceeds the allowed size limit." },
        { status: 413 }
      ),
    };
  }
  return { ok: true };
}

/**
 * Collects trusted origins for CSRF Origin/Referer validation.
 */
export function getTrustedOrigins(req: Request): Set<string> {
  const origins = new Set<string>();
  try {
    const reqUrl = new URL(req.url);
    origins.add(reqUrl.origin.toLowerCase());
  } catch {
    // ignore malformed URL
  }

  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.headers.get("host")?.trim();
  if (host) {
    const proto = forwardedProto || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
    origins.add(`${proto}://${host}`.toLowerCase());
    origins.add(`https://${host}`.toLowerCase());
    if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) {
      origins.add(`http://${host}`.toLowerCase());
    }
  }

  const webUrl = process.env.WEB_URL?.trim();
  if (webUrl) {
    try {
      origins.add(new URL(webUrl).origin.toLowerCase());
    } catch {
      // ignore invalid WEB_URL
    }
  }

  return origins;
}

/**
 * Validates Origin (or Referer fallback) on cookie-authenticated state-changing requests.
 * Non-browser Bearer / CRON requests carrying an explicit authorization header are exempt.
 */
export function validateRequestOrigin(req: Request): {
  valid: boolean;
  reason?: string;
} {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { valid: true };
  }

  // Non-browser cron/service calls using explicit Authorization or X-Cron-Secret headers
  if (req.headers.get("authorization") || req.headers.get("x-cron-secret")) {
    return { valid: true };
  }

  const trusted = getTrustedOrigins(req);
  const originHeader = req.headers.get("origin")?.trim();

  if (originHeader) {
    if (originHeader === "null") {
      return { valid: false, reason: "Untrusted null origin" };
    }
    try {
      const origin = new URL(originHeader).origin.toLowerCase();
      if (!trusted.has(origin)) {
        return { valid: false, reason: "Cross-origin request rejected" };
      }
      return { valid: true };
    } catch {
      return { valid: false, reason: "Malformed Origin header" };
    }
  }

  const refererHeader = req.headers.get("referer")?.trim();
  if (refererHeader) {
    try {
      const refererOrigin = new URL(refererHeader).origin.toLowerCase();
      if (!trusted.has(refererOrigin)) {
        return { valid: false, reason: "Cross-origin Referer rejected" };
      }
      return { valid: true };
    } catch {
      return { valid: false, reason: "Malformed Referer header" };
    }
  }

  // Reject browser-initiated cross-site fetch metadata even if Origin/Referer stripped
  const fetchSite = req.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite && fetchSite === "cross-site") {
    return { valid: false, reason: "Cross-site fetch rejected" };
  }

  return { valid: true };
}

/**
 * Verifies actual image file bytes (magic numbers) match an allowed format.
 * Prevents spoofed Content-Type uploads (e.g. HTML/text/SVG renamed to .png).
 */
export function validateImageMagicBytes(
  buffer: Uint8Array,
  declaredMime?: string
): { valid: true; detectedMime: "image/jpeg" | "image/png" | "image/webp" } | { valid: false; reason: string } {
  if (!buffer || buffer.length < 12) {
    return { valid: false, reason: "File is too small or corrupted." };
  }

  let detected: "image/jpeg" | "image/png" | "image/webp" | null = null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detected = "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detected = "image/png";
  }
  // WebP: RIFF....WEBP
  else if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    detected = "image/webp";
  }

  if (!detected) {
    return {
      valid: false,
      reason: "Invalid image content. Only authentic JPEG, PNG, and WebP images are allowed.",
    };
  }

  if (declaredMime) {
    const normalized = declaredMime.trim().toLowerCase().replace("image/jpg", "image/jpeg");
    if (normalized && normalized !== detected) {
      return {
        valid: false,
        reason: "File content does not match the declared image type.",
      };
    }
  }

  return { valid: true, detectedMime: detected };
}

/**
 * Neutralizes spreadsheet formula injection (OWASP CSV Injection) while preserving readable text.
 */
export function neutralizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Centralized server-side RBAC helper for route handlers.
 */
export function assertAuthorizedRole(
  user: SessionUser | null,
  allowedRoles: readonly AppRole[]
): { ok: true; user: SessionUser } | { ok: false; response: Response } {
  if (!user) {
    return {
      ok: false,
      response: Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      ),
    };
  }
  if (!allowedRoles.includes(user.Role)) {
    return {
      ok: false,
      response: Response.json(
        { success: false, message: "Forbidden: Insufficient permissions" },
        { status: 403 }
      ),
    };
  }
  return { ok: true, user };
}

/**
 * Centralized tenant-boundary check. Super Admins bypass college scoping.
 */
export function assertSameCollege(
  user: SessionUser,
  targetCollegeId: number | null | undefined
): boolean {
  if (user.Role === "SUPER_ADMIN") return true;
  if (targetCollegeId === null || targetCollegeId === undefined) return false;
  return user.CollegeID === targetCollegeId;
}
