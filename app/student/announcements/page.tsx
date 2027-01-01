import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { sanitizeEmailHtml } from "@/app/lib/sanitizeHtml";
import StudentAnnouncementsClient, {
  type StudentAnnouncementRow,
} from "./StudentAnnouncementsClient";

export const dynamic = "force-dynamic";

export default async function StudentAnnouncementsPage() {
  const user = await getSessionUser();
  if (!user || user.Role !== "STUDENT") redirect("/login");

  const records = await prisma.notificationOutbox.findMany({
    where: {
      CollegeID: user.CollegeID,
      Status: "SENT",
      EventType: {
        in: ["MENTOR_ANNOUNCEMENT", "ADMIN_STUDENT_EMAIL", "ADMIN_CUSTOM_EMAIL"],
      },
      RecipientEmail: {
        equals: user.Email,
        mode: "insensitive",
      },
    },
    orderBy: [{ SentAt: "desc" }, { CreatedAt: "desc" }],
    take: 150,
    select: {
      OutboxSID: true,
      EventType: true,
      Payload: true,
      SentAt: true,
      CreatedAt: true,
    },
  });

  const rows: StudentAnnouncementRow[] = records.map((r) => {
    const payload =
      r.Payload && typeof r.Payload === "object" && !Array.isArray(r.Payload)
        ? (r.Payload as Record<string, unknown>)
        : {};
    const isMentor = r.EventType === "MENTOR_ANNOUNCEMENT";
    const rawBody =
      typeof payload.bodyHtml === "string" && payload.bodyHtml.trim()
        ? sanitizeEmailHtml(payload.bodyHtml)
        : null;

    return {
      outboxSid: r.OutboxSID,
      source: isMentor ? "MENTOR" : "ADMIN",
      senderName:
        typeof payload.sentBy === "string" && payload.sentBy.trim()
          ? payload.sentBy
          : isMentor
            ? "Your Mentor"
            : "College Admin",
      replyTo:
        typeof payload.replyTo === "string" && payload.replyTo.trim()
          ? payload.replyTo.trim()
          : null,
      department:
        typeof payload.department === "string" && payload.department.trim()
          ? payload.department.trim()
          : null,
      collegeName:
        typeof payload.collegeName === "string" && payload.collegeName.trim()
          ? payload.collegeName.trim()
          : user.college.CollegeName || "College",
      category:
        typeof payload.category === "string" && payload.category.trim()
          ? payload.category
          : isMentor
            ? "ANNOUNCEMENT"
            : "COLLEGE_NOTICE",
      subject:
        typeof payload.subject === "string" && payload.subject.trim()
          ? payload.subject
          : "Announcement",
      bodyHtml: rawBody,
      sentAtIso: (r.SentAt || r.CreatedAt).toISOString(),
    };
  });

  return <StudentAnnouncementsClient announcements={rows} />;
}
