import { prisma } from "@/app/lib/prisma";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { sendResetEmail } from "@/app/lib/forgotpassmail";
import { ForgotPasswordSchema, formatZodErrorMessage } from "@/app/lib/validation";
import { checkAccountAndIpRateLimit, getClientIp } from "@/app/lib/rateLimit";
import { checkContentLength } from "@/app/lib/security";
import { logAuditEvent } from "@/app/lib/audit";
import { SchemaCodes, generateUniqueSID, hashToken } from "@/app/lib/schemaCodes";

export async function POST(req: Request) {
  const sizeCheck = checkContentLength(req, 8 * 1024);
  if (!sizeCheck.ok) return sizeCheck.response;

  const ip = getClientIp(req);
  const body = await req.json().catch(() => null);
  const parsed = ForgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodErrorMessage(parsed.error) },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  const rl = await checkAccountAndIpRateLimit({
    scope: "forgot-pw",
    accountKey: normalizedEmail,
    ip,
    accountLimit: 4,
    ipLimit: 40,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reset requests. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  const user = await prisma.users.findFirst({
    where: {
      Email: { equals: normalizedEmail, mode: "insensitive" },
    },
  });

  if (!user) {
    return NextResponse.json({ message: "If email exists, link sent" });
  }

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    // Invalidate any prior unconsumed reset tokens for this account
    await tx.passwordResetTokens.updateMany({
      where: { UserID: user.UserID, ConsumedAt: null },
      data: { ConsumedAt: new Date() },
    });

    await tx.passwordResetTokens.create({
      data: {
        ResetTokenSID: generateUniqueSID(SchemaCodes.PasswordResetToken),
        UserID: user.UserID,
        TokenHash: hashToken(token),
        ExpiresAt: expiresAt,
      },
    });
  });

  await logAuditEvent({
    actorUserId: user.UserID,
    collegeId: user.CollegeID,
    action: "AUTH_PASSWORD_RESET_REQUESTED",
    reason: "Password reset link issued",
    metadata: { ip },
  });

  const resetLink = `${process.env.WEB_URL || new URL(req.url).origin}/reset-password?token=${token}`;

  try {
    await sendResetEmail(user.Email, resetLink);
  } catch (err) {
    console.error("Email service failed:", err);
  }

  return NextResponse.json({ message: "Reset link sent" });
}
