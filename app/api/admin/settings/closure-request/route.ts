import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { generateUniqueSID, SchemaCodes } from "@/app/lib/schemaCodes";
import { sendGenericSuperAdminMail } from "@/app/lib/billingServer";
import { escapeEmailHtml } from "@/app/lib/emailTemplate";

const closureSchema = z.object({
  reason: z.string().trim().min(5, "Please provide a brief reason (min 5 characters)").max(1000),
});

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Admin access required" },
        { status: sessionUser ? 403 : 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = closureSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Please enter a valid reason.",
        },
        { status: 400 }
      );
    }

    const college = await prisma.colleges.findUnique({
      where: { CollegeID: sessionUser.CollegeID },
      select: { CollegeID: true, CollegeName: true, CollegeCode: true, Email: true },
    });
    if (!college) {
      return NextResponse.json(
        { success: false, message: "College not found." },
        { status: 404 }
      );
    }

    await prisma.subscriptionAuditLogs.create({
      data: {
        AuditSID: generateUniqueSID(SchemaCodes.SubscriptionAuditLog),
        ActorUserID: sessionUser.UserID,
        ActorRole: "ADMIN",
        CollegeID: college.CollegeID,
        Action: "CLOSURE_REQUESTED",
        Reason: parsed.data.reason,
        Metadata: {
          requestedByEmail: sessionUser.Email,
          requestedByName: sessionUser.Name,
        },
      },
    });

    const supportEmail =
      process.env.MENTORA_BILLING_EMAIL || process.env.EMAIL_USER || "";
    if (supportEmail && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      try {
        await sendGenericSuperAdminMail({
          to: supportEmail,
          subject: `Cancellation / Closure Request — ${college.CollegeName} (${college.CollegeCode})`,
          preheader: `Cancellation request from ${college.CollegeName}`,
          bodyHtml: `<p><strong>${escapeEmailHtml(college.CollegeName)}</strong> (${escapeEmailHtml(college.CollegeCode)}) has requested subscription cancellation / account closure.</p>
<p><strong>Requested by:</strong> ${escapeEmailHtml(sessionUser.Name)} (${escapeEmailHtml(sessionUser.Email)})</p>
<p><strong>Reason:</strong><br/>${escapeEmailHtml(parsed.data.reason)}</p>`,
        });
      } catch (mailErr) {
        console.error("Failed to send closure request email:", mailErr);
      }
    }

    return NextResponse.json({
      success: true,
      message:
        "Cancellation request submitted. Mentora support will review it and confirm via email.",
    });
  } catch (err) {
    console.error("Closure request error:", err);
    return NextResponse.json(
      { success: false, message: "Could not submit cancellation request." },
      { status: 500 }
    );
  }
}
