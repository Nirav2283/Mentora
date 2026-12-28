import { prisma } from "@/app/lib/prisma";
import { NextResponse } from "next/server";
import { hashToken } from "@/app/lib/schemaCodes";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token")?.trim();
  const baseUrl = (process.env.WEB_URL || new URL(req.url).origin).replace(/\/+$/, "");

  if (!token) {
    return NextResponse.json({ error: "Verification token is missing." }, { status: 400 });
  }

  const tokenHash = hashToken(token);
  const now = new Date();

  const status = await prisma.$transaction(async (tx) => {
    const record = await tx.emailVerificationTokens.findUnique({
      where: { TokenHash: tokenHash },
      select: {
        VerificationTokenID: true,
        UserID: true,
        ExpiresAt: true,
        ConsumedAt: true,
        User: { select: { EmailVerified: true } },
      },
    });

    if (!record) return "INVALID" as const;

    // Handle email scanner / browser prefetch / double-click gracefully
    if (record.ConsumedAt) {
      return record.User.EmailVerified === 1
        ? ("ALREADY_VERIFIED" as const)
        : ("INVALID" as const);
    }

    if (record.ExpiresAt <= now) {
      return record.User.EmailVerified === 1
        ? ("ALREADY_VERIFIED" as const)
        : ("EXPIRED" as const);
    }

    const claimed = await tx.emailVerificationTokens.updateMany({
      where: {
        VerificationTokenID: record.VerificationTokenID,
        ConsumedAt: null,
        ExpiresAt: { gt: now },
      },
      data: { ConsumedAt: now },
    });

    if (claimed.count !== 1) {
      return record.User.EmailVerified === 1
        ? ("ALREADY_VERIFIED" as const)
        : ("INVALID" as const);
    }

    await tx.users.update({
      where: { UserID: record.UserID },
      data: { EmailVerified: 1 },
    });

    return "VERIFIED" as const;
  });

  if (status === "VERIFIED" || status === "ALREADY_VERIFIED") {
    return NextResponse.redirect(`${baseUrl}/login`);
  }

  if (status === "EXPIRED") {
    return NextResponse.json(
      {
        error:
          "This verification link has expired. Please sign in with Google/OTP or contact support.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json(
    { error: "Invalid verification link." },
    { status: 400 }
  );
}
