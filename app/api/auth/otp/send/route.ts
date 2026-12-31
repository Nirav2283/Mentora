import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { emailSchema, formatZodErrorMessage } from "@/app/lib/validation";
import { checkAccountAndIpRateLimit, getClientIp } from "@/app/lib/rateLimit";
import { checkContentLength } from "@/app/lib/security";
import {
  OTP_EXPIRY_MS,
  OTP_RESEND_COOLDOWN_MS,
  generateOtpCode,
  hashOtpCode,
} from "@/app/lib/otp";
import { sendLoginOtpEmail } from "@/app/lib/loginOtpMail";
import {
  AccountStatusIds,
  ActivityStatusIds,
  RoleIds,
  SchemaCodes,
  generateUniqueSID,
} from "@/app/lib/schemaCodes";

export async function POST(req: Request) {
  try {
    const sizeCheck = checkContentLength(req, 8 * 1024);
    if (!sizeCheck.ok) return sizeCheck.response;

    const ip = getClientIp(req);
    const body = await req.json().catch(() => null);
    const parsed = emailSchema.safeParse(body?.email);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: formatZodErrorMessage(parsed.error) },
        { status: 400 }
      );
    }

    const email = parsed.data.trim().toLowerCase();

    const rl = await checkAccountAndIpRateLimit({
      scope: "otp-send",
      accountKey: email,
      ip,
      accountLimit: 6,
      ipLimit: 80, // shared campus NAT friendly
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many OTP requests. Please wait a few minutes." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const user = await prisma.users.findFirst({
      where: { Email: { equals: email, mode: "insensitive" } },
      include: {
        Student: { select: { ActivityStatusID: true } },
      },
    });

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message:
            "No registered account found for this email. Only registered college users can sign in.",
        },
        { status: 404 }
      );
    }

    const isInactiveStudent =
      user.RoleID === RoleIds.STUDENT &&
      user.Student?.ActivityStatusID === ActivityStatusIds.INACTIVE;

    if (user.AccountStatusID === AccountStatusIds.SUSPENDED || isInactiveStudent) {
      return NextResponse.json(
        {
          success: false,
          message: "Your account is inactive or suspended. Please contact your administrator.",
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const recentOtp = await prisma.loginOtps.findFirst({
      where: {
        UserID: user.UserID,
        ConsumedAt: null,
      },
      orderBy: { CreatedAt: "desc" },
    });

    if (recentOtp) {
      const elapsed = now.getTime() - new Date(recentOtp.LastSentAt).getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        return NextResponse.json(
          {
            success: false,
            message: `Please wait ${waitSeconds}s before requesting a new OTP.`,
            retryAfterSeconds: waitSeconds,
          },
          { status: 429 }
        );
      }
    }

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      console.error("OTP send aborted: EMAIL_USER or EMAIL_PASS is not configured.");
      return NextResponse.json(
        {
          success: false,
          message: "Email service is not configured on the server. Please contact your administrator.",
        },
        { status: 500 }
      );
    }

    const otp = generateOtpCode();
    const otpHash = hashOtpCode(user.Email, otp);
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

    const createdOtp = await prisma.$transaction(async (tx) => {
      await tx.loginOtps.updateMany({
        where: { UserID: user.UserID, ConsumedAt: null },
        data: { ConsumedAt: now },
      });

      return tx.loginOtps.create({
        data: {
          OtpSID: generateUniqueSID(SchemaCodes.LoginOtp),
          UserID: user.UserID,
          OtpHash: otpHash,
          ExpiresAt: expiresAt,
          Attempts: 0,
          LastSentAt: now,
        },
      });
    });

    try {
      await sendLoginOtpEmail(user.Email, user.Name, otp);
    } catch (mailErr) {
      // Mark the un-sent OTP consumed so the user is not blocked by the 60s resend cooldown
      await prisma.loginOtps
        .update({
          where: { OtpID: createdOtp.OtpID },
          data: { ConsumedAt: new Date() },
        })
        .catch(() => undefined);
      throw mailErr;
    }

    return NextResponse.json({
      success: true,
      message: "OTP sent to your registered email.",
      cooldownSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  } catch (err) {
    console.error("Failed to send login OTP:", err);
    const devDetail =
      process.env.NODE_ENV !== "production" && err instanceof Error
        ? ` (${err.message})`
        : "";
    return NextResponse.json(
      {
        success: false,
        message: `Unable to send OTP right now. Please try again.${devDetail}`,
      },
      { status: 500 }
    );
  }
}
