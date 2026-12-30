import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import {
  ActivityStatusIds,
  SchemaCodes,
  generateUniqueSID,
  isValidSID,
} from "@/app/lib/schemaCodes";
import { sendGenericSuperAdminMail } from "@/app/lib/billingServer";
import { escapeEmailHtml } from "@/app/lib/emailTemplate";

const patchSchema = z.object({
  status: z.enum(["PENDING", "RESOLVED", "DISMISSED"]),
  resolutionNote: z.string().trim().max(1000).optional(),
  cancelSubscription: z.boolean().optional().default(false),
  sendEmail: z.boolean().optional().default(false),
});

function readMeta(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ sid: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }
    if (sessionUser.Role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Super Admin access required" },
        { status: 403 }
      );
    }

    const { sid: rawSid } = await context.params;
    const auditSid = rawSid?.trim();
    if (!isValidSID(auditSid, SchemaCodes.SubscriptionAuditLog)) {
      return NextResponse.json(
        { success: false, message: "Invalid request ID" },
        { status: 400 }
      );
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsed = patchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Invalid update payload",
        },
        { status: 400 }
      );
    }

    const existing = await prisma.subscriptionAuditLogs.findUnique({
      where: { AuditSID: auditSid },
      include: {
        Colleges: {
          select: {
            CollegeID: true,
            CollegeSID: true,
            CollegeName: true,
            CollegeCode: true,
            Email: true,
            SubscriptionStatus: true,
          },
        },
      },
    });

    if (!existing || existing.Action !== "CLOSURE_REQUESTED") {
      return NextResponse.json(
        { success: false, message: "Cancellation request not found" },
        { status: 404 }
      );
    }

    const { status, resolutionNote, cancelSubscription, sendEmail } =
      parsed.data;
    const prevMeta = readMeta(existing.Metadata);
    const now = new Date();
    const cleanup90Days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
    const finalNote = resolutionNote?.trim() || null;

    const didCancel =
      cancelSubscription &&
      Boolean(existing.Colleges) &&
      existing.Colleges?.SubscriptionStatus !== "CANCELLED";

    const nextMeta: Record<string, string | boolean | null> = {
      requestedByEmail:
        typeof prevMeta.requestedByEmail === "string"
          ? prevMeta.requestedByEmail
          : null,
      requestedByName:
        typeof prevMeta.requestedByName === "string"
          ? prevMeta.requestedByName
          : null,
      status: didCancel ? "RESOLVED" : status,
      resolutionNote: finalNote,
      cancelledSubscription:
        didCancel || prevMeta.cancelledSubscription === true,
      resolvedAt:
        didCancel || status !== "PENDING" ? now.toISOString() : null,
      resolvedByName:
        didCancel || status !== "PENDING" ? sessionUser.Name : null,
      resolvedByEmail:
        didCancel || status !== "PENDING" ? sessionUser.Email : null,
    };

    await prisma.$transaction(async (tx) => {
      await tx.subscriptionAuditLogs.update({
        where: { AuditID: existing.AuditID },
        data: { Metadata: nextMeta },
      });

      if (didCancel && existing.Colleges) {
        await tx.subscriptionTerms.updateMany({
          where: { CollegeID: existing.Colleges.CollegeID, Status: "ACTIVE" },
          data: { Status: "CANCELLED", ClosedAt: now, UpdatedAt: now },
        });

        await tx.colleges.update({
          where: { CollegeID: existing.Colleges.CollegeID },
          data: {
            ActivityStatusID: ActivityStatusIds.INACTIVE,
            SubscriptionStatus: "CANCELLED",
            LifecycleStatus: "CANCELLED",
            CleanupEligibleAt: cleanup90Days,
          },
        });

        await tx.subscriptionAuditLogs.create({
          data: {
            AuditSID: generateUniqueSID(SchemaCodes.SubscriptionAuditLog),
            ActorUserID: sessionUser.UserID,
            ActorRole: "SUPER_ADMIN",
            CollegeID: existing.Colleges.CollegeID,
            Action: "COLLEGE_CANCELLED",
            Reason:
              finalNote ||
              existing.Reason ||
              "Subscription cancelled upon admin request.",
            Metadata: { sourceAuditSid: existing.AuditSID },
          },
        });
      }
    });

    if (sendEmail && existing.Colleges) {
      const targetEmail =
        (typeof prevMeta.requestedByEmail === "string" &&
          prevMeta.requestedByEmail) ||
        existing.Colleges.Email ||
        "";

      if (targetEmail && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
        const subject = didCancel
          ? `Mentora subscription cancelled for ${existing.Colleges.CollegeName}`
          : status === "DISMISSED"
            ? `Update on your cancellation request — ${existing.Colleges.CollegeName}`
            : `Cancellation request reviewed — ${existing.Colleges.CollegeName}`;

        const bodyHtml = didCancel
          ? `<p>Dear <strong>${escapeEmailHtml(existing.Colleges.CollegeName)} Admin</strong>,</p>
<p>Your subscription cancellation request has been processed and your Mentora subscription is now cancelled. Your institutional data will be retained safely for 90 days in case you wish to export or reactivate.</p>
${finalNote ? `<p><strong>Note from Mentora:</strong> ${escapeEmailHtml(finalNote)}</p>` : ""}
<p>Please contact Mentora support if you have any questions.</p>`
          : `<p>Dear <strong>${escapeEmailHtml(existing.Colleges.CollegeName)} Admin</strong>,</p>
<p>Your cancellation request has been marked as <strong>${escapeEmailHtml(status)}</strong> by our team.</p>
${finalNote ? `<p><strong>Note from Mentora:</strong> ${escapeEmailHtml(finalNote)}</p>` : ""}
<p>Please reply or contact Mentora support if you need any further assistance.</p>`;

        try {
          await sendGenericSuperAdminMail({
            to: targetEmail,
            subject,
            preheader: subject,
            bodyHtml,
          });
          await prisma.notificationOutbox.create({
            data: {
              OutboxSID: generateUniqueSID(SchemaCodes.NotificationOutbox),
              DedupeKey: generateUniqueSID("DED"),
              CollegeID: existing.Colleges.CollegeID,
              EventType: didCancel
                ? "COLLEGE_CANCELLED"
                : "CLOSURE_REQUEST_UPDATED",
              RecipientEmail: targetEmail,
              Payload: {
                collegeName: existing.Colleges.CollegeName,
                subject,
              },
              Status: "SENT",
              SentAt: now,
              UpdatedAt: now,
            },
          });
        } catch (mailErr) {
          console.error("Failed to send cancellation update email:", mailErr);
        }
      }
    }

    revalidatePath("/super-admin/cancellation-requests");
    revalidatePath("/super-admin/colleges");
    revalidatePath("/super-admin/dashboard");

    return NextResponse.json({
      success: true,
      message: didCancel
        ? `${existing.Colleges?.CollegeName} cancelled and request resolved`
        : `Request marked as ${String(nextMeta.status).toLowerCase()}`,
      request: {
        AuditSID: existing.AuditSID,
        status: nextMeta.status,
        resolutionNote: nextMeta.resolutionNote,
        cancelledSubscription: nextMeta.cancelledSubscription,
        resolvedAt: nextMeta.resolvedAt,
        resolvedByName: nextMeta.resolvedByName,
        resolvedByEmail: nextMeta.resolvedByEmail,
        collegeSubscriptionStatus: didCancel
          ? "CANCELLED"
          : existing.Colleges?.SubscriptionStatus ?? null,
      },
    });
  } catch (error) {
    console.error("Error updating cancellation request:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update cancellation request" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ sid: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }
    if (sessionUser.Role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Super Admin access required" },
        { status: 403 }
      );
    }

    const { sid: rawSid } = await context.params;
    const auditSid = rawSid?.trim();
    if (!isValidSID(auditSid, SchemaCodes.SubscriptionAuditLog)) {
      return NextResponse.json(
        { success: false, message: "Invalid request ID" },
        { status: 400 }
      );
    }

    const existing = await prisma.subscriptionAuditLogs.findUnique({
      where: { AuditSID: auditSid },
      select: { AuditID: true, Action: true },
    });

    if (!existing || existing.Action !== "CLOSURE_REQUESTED") {
      return NextResponse.json(
        { success: false, message: "Cancellation request not found" },
        { status: 404 }
      );
    }

    await prisma.subscriptionAuditLogs.delete({
      where: { AuditID: existing.AuditID },
    });

    revalidatePath("/super-admin/cancellation-requests");
    revalidatePath("/super-admin/dashboard");

    return NextResponse.json({
      success: true,
      message: "Cancellation request deleted",
    });
  } catch (error) {
    console.error("Error deleting cancellation request:", error);
    return NextResponse.json(
      { success: false, message: "Failed to delete cancellation request" },
      { status: 500 }
    );
  }
}
