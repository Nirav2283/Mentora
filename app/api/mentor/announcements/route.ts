import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/app/lib/auth";
import { checkFeatureAccess } from "@/app/lib/planEntitlements";
import { prisma } from "@/app/lib/prisma";
import {
  ActivityStatusIds,
  generateUniqueSID,
  SchemaCodes,
} from "@/app/lib/schemaCodes";
import { sendGenericSuperAdminMail } from "@/app/lib/billingServer";
import { escapeEmailHtml } from "@/app/lib/emailTemplate";
import { sanitizeEmailHtml } from "@/app/lib/sanitizeHtml";
import { checkDistributedRateLimit } from "@/app/lib/rateLimit";
import { logAuditEvent } from "@/app/lib/audit";

export const dynamic = "force-dynamic";

const sendAnnouncementSchema = z.object({
  studentSids: z
    .array(z.string().trim().min(1))
    .min(1, "Please select at least one assigned student")
    .max(300, "Maximum 300 recipients per announcement"),
  subject: z.string().trim().min(3, "Subject is required").max(200),
  bodyHtml: z.string().trim().min(5, "Message body is required").max(30000),
  category: z
    .enum(["EXAM_REMINDER", "MEETING_NOTICE", "STUDY_LINK", "GENERAL"])
    .optional()
    .default("GENERAL"),
});

function replaceMentorVars({
  input,
  isHtml,
  studentName,
  enrollmentNo,
  department,
  mentorName,
  collegeName,
}: {
  input: string;
  isHtml: boolean;
  studentName: string;
  enrollmentNo: string;
  department: string;
  mentorName: string;
  collegeName: string;
}) {
  const val = (v: string) => (isHtml ? escapeEmailHtml(v) : v);
  return input
    .replace(/\{\s*Name\s*\}/gi, val(studentName))
    .replace(/\{\s*EnrollmentNo\s*\}/gi, val(enrollmentNo))
    .replace(/\{\s*Department\s*\}/gi, val(department))
    .replace(/\{\s*MentorName\s*\}/gi, val(mentorName))
    .replace(/\{\s*CollegeName\s*\}/gi, val(collegeName));
}

export async function GET() {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "MENTOR") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const featureCheck = await checkFeatureAccess(
      sessionUser.CollegeID,
      "featEmailReminders",
      "Announcements & Email Reminders"
    );
    if (!featureCheck.allowed) {
      return NextResponse.json(
        { error: "Announcements are not enabled for your college." },
        { status: 403 }
      );
    }

    const mentor = await prisma.mentors.findFirst({
      where: { UserID: sessionUser.UserID, CollegeID: sessionUser.CollegeID },
      select: { MentorID: true },
    });
    if (!mentor) {
      return NextResponse.json(
        { error: "Mentor profile not found" },
        { status: 404 }
      );
    }

    const now = new Date();
    const [mappings, rawHistory] = await Promise.all([
      prisma.studentMentors.findMany({
        where: {
          MentorID: mentor.MentorID,
          CollegeID: sessionUser.CollegeID,
          FromDate: { lte: now },
          Student: { ActivityStatusID: ActivityStatusIds.ACTIVE },
          OR: [{ ToDate: null }, { ToDate: { gt: now } }],
        },
        orderBy: { Student: { User: { Name: "asc" } } },
        select: {
          Student: {
            select: {
              StudentSID: true,
              EnrollmentNo: true,
              CurrentSem: true,
              Department: { select: { DepartmentName: true } },
              User: { select: { Name: true, Email: true } },
            },
          },
        },
      }),
      prisma.notificationOutbox.findMany({
        where: {
          CollegeID: sessionUser.CollegeID,
          EventType: "MENTOR_ANNOUNCEMENT",
          Payload: {
            path: ["mentorUserId"],
            equals: sessionUser.UserID,
          },
        },
        orderBy: { CreatedAt: "desc" },
        take: 100,
        select: {
          OutboxSID: true,
          RecipientEmail: true,
          Status: true,
          Payload: true,
          LastError: true,
          SentAt: true,
          CreatedAt: true,
        },
      }),
    ]);

    // Deduplicate active students by StudentSID
    const seen = new Set<string>();
    const students: Array<{
      sid: string;
      name: string;
      email: string;
      enrollmentNo: string;
      currentSem: number | null;
      departmentName: string;
    }> = [];
    for (const m of mappings) {
      const s = m.Student;
      if (seen.has(s.StudentSID)) continue;
      seen.add(s.StudentSID);
      students.push({
        sid: s.StudentSID,
        name: s.User.Name,
        email: s.User.Email,
        enrollmentNo: s.EnrollmentNo,
        currentSem: s.CurrentSem,
        departmentName: s.Department?.DepartmentName || "Unassigned",
      });
    }

    const history = rawHistory.map((h) => {
      const payload =
        h.Payload && typeof h.Payload === "object" && !Array.isArray(h.Payload)
          ? (h.Payload as Record<string, unknown>)
          : {};
      return {
        outboxSid: h.OutboxSID,
        recipientEmail: h.RecipientEmail,
        recipientName:
          typeof payload.recipientName === "string"
            ? payload.recipientName
            : "Student",
        subject:
          typeof payload.subject === "string" ? payload.subject : "Announcement",
        category:
          typeof payload.category === "string" ? payload.category : "GENERAL",
        status: h.Status,
        lastError: h.LastError,
        sentAt: (h.SentAt || h.CreatedAt).toISOString(),
      };
    });

    return NextResponse.json({
      students,
      history,
      mentorName: sessionUser.Name,
      collegeName: sessionUser.college.CollegeName || "College",
    });
  } catch (err) {
    console.error("Mentor announcements GET error:", err);
    return NextResponse.json(
      { error: "Failed to load mentees" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "MENTOR") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const featureCheck = await checkFeatureAccess(
      sessionUser.CollegeID,
      "featEmailReminders",
      "Announcements & Email Reminders"
    );
    if (!featureCheck.allowed) {
      return NextResponse.json(
        { error: "Announcements are not enabled for your college." },
        { status: 403 }
      );
    }

    const rl = await checkDistributedRateLimit(
      `mentor-announce:${sessionUser.UserID}`,
      10,
      15 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error:
            "Too many announcements sent recently. Please wait a few minutes.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      return NextResponse.json(
        { error: "Email service is not configured on the server." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = sendAnnouncementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid message data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const mentor = await prisma.mentors.findFirst({
      where: { UserID: sessionUser.UserID, CollegeID: sessionUser.CollegeID },
      select: { MentorID: true },
    });
    if (!mentor) {
      return NextResponse.json(
        { error: "Mentor profile not found" },
        { status: 404 }
      );
    }

    // Strict IDOR & tenant scoping: resolve ONLY active assigned students of THIS mentor
    const now = new Date();
    const uniqueRequested = Array.from(new Set(data.studentSids));
    const mappings = await prisma.studentMentors.findMany({
      where: {
        MentorID: mentor.MentorID,
        CollegeID: sessionUser.CollegeID,
        FromDate: { lte: now },
        Student: {
          StudentSID: { in: uniqueRequested },
          ActivityStatusID: ActivityStatusIds.ACTIVE,
        },
        OR: [{ ToDate: null }, { ToDate: { gt: now } }],
      },
      select: {
        Student: {
          select: {
            StudentSID: true,
            EnrollmentNo: true,
            Department: { select: { DepartmentName: true } },
            User: { select: { Name: true, Email: true } },
          },
        },
      },
    });

    const seenEmails = new Set<string>();
    const targets: Array<{
      email: string;
      name: string;
      enrollmentNo: string;
      department: string;
    }> = [];
    for (const m of mappings) {
      const email = m.Student.User.Email?.trim().toLowerCase();
      if (!email || seenEmails.has(email)) continue;
      seenEmails.add(email);
      targets.push({
        email,
        name: m.Student.User.Name,
        enrollmentNo: m.Student.EnrollmentNo,
        department: m.Student.Department?.DepartmentName || "Unassigned",
      });
    }

    if (targets.length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid active assigned mentees found for the selected recipients.",
        },
        { status: 403 }
      );
    }

    const collegeName = sessionUser.college.CollegeName || "College";
    const safeRawHtml = sanitizeEmailHtml(data.bodyHtml);
    let sentCount = 0;
    const failed: Array<{ email: string; error: string }> = [];

    for (const target of targets) {
      const finalSubject = replaceMentorVars({
        input: data.subject,
        isHtml: false,
        studentName: target.name,
        enrollmentNo: target.enrollmentNo,
        department: target.department,
        mentorName: sessionUser.Name,
        collegeName,
      });

      const finalBodyHtml = sanitizeEmailHtml(
        replaceMentorVars({
          input: safeRawHtml,
          isHtml: true,
          studentName: target.name,
          enrollmentNo: target.enrollmentNo,
          department: target.department,
          mentorName: sessionUser.Name,
          collegeName,
        })
      );

      try {
        await sendGenericSuperAdminMail({
          to: target.email,
          subject: finalSubject,
          preheader: finalSubject,
          bodyHtml: finalBodyHtml,
          fromName: `${sessionUser.Name} via Mentora`,
          replyTo: sessionUser.Email,
          footerNote: `Sent by ${sessionUser.Name} (${collegeName}) via Mentora. Click Reply to respond directly to your mentor.`,
        });

        await prisma.notificationOutbox.create({
          data: {
            OutboxSID: generateUniqueSID(SchemaCodes.NotificationOutbox),
            DedupeKey: generateUniqueSID("DED"),
            CollegeID: sessionUser.CollegeID,
            EventType: "MENTOR_ANNOUNCEMENT",
            RecipientEmail: target.email,
            Payload: {
              mentorUserId: sessionUser.UserID,
              sentBy: sessionUser.Name,
              replyTo: sessionUser.Email,
              recipientName: target.name,
              enrollmentNo: target.enrollmentNo,
              department: target.department,
              collegeName,
              category: data.category,
              subject: finalSubject,
              bodyHtml: finalBodyHtml.slice(0, 25000),
            },
            Status: "SENT",
            SentAt: new Date(),
            UpdatedAt: new Date(),
          },
        });
        sentCount += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Send failed";
        failed.push({ email: target.email, error: message });
        await prisma.notificationOutbox.create({
          data: {
            OutboxSID: generateUniqueSID(SchemaCodes.NotificationOutbox),
            DedupeKey: generateUniqueSID("DED"),
            CollegeID: sessionUser.CollegeID,
            EventType: "MENTOR_ANNOUNCEMENT",
            RecipientEmail: target.email,
            Payload: {
              mentorUserId: sessionUser.UserID,
              sentBy: sessionUser.Name,
              replyTo: sessionUser.Email,
              recipientName: target.name,
              enrollmentNo: target.enrollmentNo,
              department: target.department,
              collegeName,
              category: data.category,
              subject: finalSubject,
              bodyHtml: finalBodyHtml.slice(0, 25000),
            },
            Status: "FAILED",
            LastError: message,
            UpdatedAt: new Date(),
          },
        });
      }
    }

    await logAuditEvent({
      actorUserId: sessionUser.UserID,
      actorRole: "MENTOR",
      collegeId: sessionUser.CollegeID,
      action: "MENTOR_ANNOUNCEMENT_SENT",
      reason: `Sent announcement to ${sentCount}/${targets.length} mentees`,
      metadata: {
        category: data.category,
        totalRecipients: targets.length,
        sentCount,
        failedCount: failed.length,
      },
    });

    return NextResponse.json({
      success: sentCount > 0,
      sentCount,
      total: targets.length,
      failed,
      message:
        failed.length === 0
          ? `Announcement sent to ${sentCount} mentee${sentCount === 1 ? "" : "s"}.`
          : `Sent to ${sentCount} of ${targets.length} mentees (${failed.length} failed).`,
    });
  } catch (err) {
    console.error("Mentor announcements POST error:", err);
    return NextResponse.json(
      { error: "Failed to send announcement" },
      { status: 500 }
    );
  }
}
