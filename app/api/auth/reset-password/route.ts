import { prisma } from "@/app/lib/prisma";
import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { ResetPasswordSchema, formatZodErrorMessage } from "@/app/lib/validation";
import { checkDistributedRateLimit, getClientIp } from "@/app/lib/rateLimit";
import { checkContentLength } from "@/app/lib/security";
import { logAuditEvent } from "@/app/lib/audit";
import { SchemaCodes, generateUniqueSID, hashToken } from "@/app/lib/schemaCodes";

export async function POST(req: Request) {
  const sizeCheck = checkContentLength(req, 8 * 1024);
  if (!sizeCheck.ok) return sizeCheck.response;

  const ip = getClientIp(req);
  const rl = await checkDistributedRateLimit(`reset-pw:${ip}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many password reset attempts. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = ResetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodErrorMessage(parsed.error) },
      { status: 400 }
    );
  }

  const { token, newPassword } = parsed.data;
  const tokenHash = hashToken(token);
  const hashed = await bcrypt.hash(newPassword, 10);
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const record = await tx.passwordResetTokens.findUnique({
      where: { TokenHash: tokenHash },
    });

    if (!record || record.ConsumedAt || record.ExpiresAt < now) {
      return { ok: false as const };
    }

    const claimed = await tx.passwordResetTokens.updateMany({
      where: {
        ResetTokenID: record.ResetTokenID,
        ConsumedAt: null,
        ExpiresAt: { gt: now },
      },
      data: { ConsumedAt: now },
    });

    if (claimed.count !== 1) {
      return { ok: false as const };
    }

    await tx.userPasswords.upsert({
      where: { UserID: record.UserID },
      update: { PasswordHash: hashed },
      create: {
        UserPasswordSID: generateUniqueSID(SchemaCodes.UserPassword),
        UserID: record.UserID,
        PasswordHash: hashed,
      },
    });

    await tx.userSessions.updateMany({
      where: { UserID: record.UserID, RevokedAt: null },
      data: { RevokedAt: now },
    });

    return { ok: true as const, userId: record.UserID };
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: "Invalid or expired token" },
      { status: 400 }
    );
  }

  await logAuditEvent({
    actorUserId: result.userId,
    action: "AUTH_PASSWORD_RESET_COMPLETED",
    reason: "Password reset completed and active sessions revoked",
    metadata: { ip },
  });

  return NextResponse.json({ message: "Password reset successful" });
}
