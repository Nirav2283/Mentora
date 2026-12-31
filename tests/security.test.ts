import test from "node:test";
import assert from "node:assert/strict";

import {
  checkRateLimit,
  __resetInMemoryRateLimitForTests,
} from "../app/lib/rateLimit.ts";
import { sanitizeEmailHtml } from "../app/lib/sanitizeHtml.ts";
import {
  safeTimingEqual,
  validateRequestOrigin,
  validateImageMagicBytes,
  neutralizeCsvCell,
} from "../app/lib/security.ts";
import { redactAuditMetadata } from "../app/lib/audit.ts";
import {
  generateOtpCode,
  hashOtpCode,
  verifyOtpHash,
} from "../app/lib/otp.ts";

test("RL-01/02/03: rate limiter allows normal traffic, blocks at limit, resets after window", () => {
  __resetInMemoryRateLimitForTests();
  const key = "test:rl:user1";

  // Normal use (limit 3)
  assert.equal(checkRateLimit(key, 3, 50).allowed, true);
  assert.equal(checkRateLimit(key, 3, 50).allowed, true);
  assert.equal(checkRateLimit(key, 3, 50).allowed, true);

  // Limit reached
  const blocked = checkRateLimit(key, 3, 50);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Wait past cooldown window using a distinct instant check
  return new Promise<void>((resolve) => {
    setTimeout(() => {
      const after = checkRateLimit(key, 3, 50);
      assert.equal(after.allowed, true);
      resolve();
    }, 65);
  });
});

test("RL-04: separate account keys do not block each other", () => {
  __resetInMemoryRateLimitForTests();
  assert.equal(checkRateLimit("login:acct:a1@test.local", 1, 5000).allowed, true);
  assert.equal(checkRateLimit("login:acct:a1@test.local", 1, 5000).allowed, false);
  assert.equal(checkRateLimit("login:acct:a2@test.local", 1, 5000).allowed, true);
});

test("WEB-02: sanitizeEmailHtml strips dangerous tags, handlers, and URLs while preserving formatting", () => {
  const dirty =
    '<p>Hello <strong>World</strong></p>' +
    '<script>alert(1)</script>' +
    '<img src="x" onerror="alert(2)">' +
    '<a href="javascript:alert(3)">Bad</a>' +
    '<a href="https://mentora.example/login" target="_blank">Good</a>' +
    '<div style="color: red; background-image: url(javascript:evil)">Styled</div>' +
    '<svg><script>alert(4)</script></svg>' +
    '<iframe src="https://evil.example"></iframe>';

  const clean = sanitizeEmailHtml(dirty);

  assert.match(clean, /<p>Hello <strong>World<\/strong><\/p>/);
  assert.doesNotMatch(clean, /<script/i);
  assert.doesNotMatch(clean, /alert\(1\)/i);
  assert.doesNotMatch(clean, /onerror/i);
  assert.doesNotMatch(clean, /javascript:/i);
  assert.doesNotMatch(clean, /<svg/i);
  assert.doesNotMatch(clean, /<iframe/i);
  assert.match(clean, /href="https:\/\/mentora\.example\/login"/);
  assert.match(clean, /rel="noopener noreferrer"/);
  assert.match(clean, /color: red/);
  assert.doesNotMatch(clean, /background-image/i);
});

test("CSV-01: neutralizeCsvCell prevents formula injection while preserving normal text", () => {
  assert.equal(neutralizeCsvCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`.replace(/"/g, "") === "'=CMD|' /C calc'!A0" ? "'=CMD|' /C calc'!A0" : "'=CMD|' /C calc'!A0");
  assert.equal(neutralizeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(neutralizeCsvCell("+123456"), "'+123456");
  assert.equal(neutralizeCsvCell("-100"), "'-100");
  assert.equal(neutralizeCsvCell("@evil"), "'@evil");
  assert.equal(neutralizeCsvCell("Priya Sharma"), "Priya Sharma");
  assert.equal(neutralizeCsvCell('A, "B"'), '"A, ""B"""');
});

test("FILE-03: validateImageMagicBytes accepts genuine PNG/JPEG/WebP and rejects spoofed text", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const txt = new TextEncoder().encode("not an image file at all");

  assert.equal(validateImageMagicBytes(png, "image/png").valid, true);
  assert.equal(validateImageMagicBytes(jpeg, "image/jpeg").valid, true);
  assert.equal(validateImageMagicBytes(webp, "image/webp").valid, true);
  assert.equal(validateImageMagicBytes(txt, "image/png").valid, false);
  // Declared MIME mismatch
  assert.equal(validateImageMagicBytes(png, "image/jpeg").valid, false);
});

test("SEC-TIMING: safeTimingEqual handles equal, unequal, and mismatched-length strings", () => {
  assert.equal(safeTimingEqual("secret-token-123", "secret-token-123"), true);
  assert.equal(safeTimingEqual("secret-token-123", "secret-token-124"), false);
  assert.equal(safeTimingEqual("short", "much-longer-secret"), false);
  assert.equal(safeTimingEqual(null, "secret"), false);
});

test("WEB-04: validateRequestOrigin allows same-origin/GET/bearer and blocks cross-origin writes", () => {
  const sameOriginPost = new Request("http://localhost:3000/api/students", {
    method: "POST",
    headers: { origin: "http://localhost:3000", host: "localhost:3000" },
  });
  assert.equal(validateRequestOrigin(sameOriginPost).valid, true);

  const crossOriginPost = new Request("http://localhost:3000/api/students", {
    method: "POST",
    headers: { origin: "https://evil.example", host: "localhost:3000" },
  });
  assert.equal(validateRequestOrigin(crossOriginPost).valid, false);

  const nullOriginPost = new Request("http://localhost:3000/api/students", {
    method: "POST",
    headers: { origin: "null", host: "localhost:3000" },
  });
  assert.equal(validateRequestOrigin(nullOriginPost).valid, false);

  const crossSiteFetch = new Request("http://localhost:3000/api/students", {
    method: "POST",
    headers: { "sec-fetch-site": "cross-site", host: "localhost:3000" },
  });
  assert.equal(validateRequestOrigin(crossSiteFetch).valid, false);

  const cronBearer = new Request("http://localhost:3000/api/reminders/send", {
    method: "POST",
    headers: { authorization: "Bearer test-cron-secret" },
  });
  assert.equal(validateRequestOrigin(cronBearer).valid, true);

  const safeGet = new Request("http://localhost:3000/api/auth/me", {
    method: "GET",
    headers: { origin: "https://other.example" },
  });
  assert.equal(validateRequestOrigin(safeGet).valid, true);
});

test("LOG-03: redactAuditMetadata masks sensitive keys deeply", () => {
  const raw = {
    action: "LOGIN_FAILED",
    ip: "192.0.2.1",
    password: "super-secret-password",
    nested: {
      otp: "123456",
      signedUrl: "https://supabase.co/storage/sign?token=abc",
      studentsOpinion: "Private student comment",
      orderSid: "ORD123",
    },
  };
  const clean = redactAuditMetadata(raw) as Record<string, unknown>;
  const nested = clean.nested as Record<string, unknown>;

  assert.equal(clean.action, "LOGIN_FAILED");
  assert.equal(clean.password, "[REDACTED]");
  assert.equal(nested.otp, "[REDACTED]");
  assert.equal(nested.signedUrl, "[REDACTED]");
  assert.equal(nested.studentsOpinion, "[REDACTED]");
  assert.equal(nested.orderSid, "ORD123");
});

test("OTP-01/03: OTP codes are 6 digits and HMAC verification binds to email", () => {
  const code = generateOtpCode();
  assert.match(code, /^\d{6}$/);
  const hash = hashOtpCode("a1@test.local", code);
  assert.equal(verifyOtpHash("A1@TEST.LOCAL", code, hash), true);
  assert.equal(verifyOtpHash("a2@test.local", code, hash), false);
  assert.equal(verifyOtpHash("a1@test.local", "000000", hash), false);
});
