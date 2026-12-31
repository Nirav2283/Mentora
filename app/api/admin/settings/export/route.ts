import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { checkDistributedRateLimit } from "@/app/lib/rateLimit";
import { neutralizeCsvCell } from "@/app/lib/security";
import { logAuditEvent } from "@/app/lib/audit";
import {
  ActivityStatusIds,
  AttendanceStatusCodeById,
  LearnerTypeCodeById,
  StressLevelCodeById,
} from "@/app/lib/schemaCodes";

export const dynamic = "force-dynamic";

function buildCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(neutralizeCsvCell).join(","),
    ...rows.map((r) => r.map(neutralizeCsvCell).join(",")),
  ].join("\n");
}

function fmtDate(d: Date | null | undefined): string {
  if (!d) return "";
  return d.toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rl = await checkDistributedRateLimit(
      `export:${sessionUser.UserID}`,
      15,
      15 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many export requests. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const type = req.nextUrl.searchParams.get("type") || "students";
    const collegeId = sessionUser.CollegeID;
    const today = new Date().toISOString().slice(0, 10);

    let csv = "";
    let filename = `mentora_${type}_${today}.csv`;

    if (type === "students") {
      const students = await prisma.students.findMany({
        where: { CollegeID: collegeId },
        orderBy: { EnrollmentNo: "asc" },
        select: {
          EnrollmentNo: true,
          CurrentSem: true,
          ParentMobileNo: true,
          ActivityStatusID: true,
          User: { select: { Name: true, Email: true, MobileNo: true } },
          Department: {
            select: {
              DepartmentName: true,
              Institute: { select: { InstituteCode: true } },
            },
          },
        },
      });
      csv = buildCsv(
        [
          "EnrollmentNo",
          "StudentName",
          "Email",
          "MobileNo",
          "ParentMobileNo",
          "InstituteCode",
          "Department",
          "CurrentSem",
          "Status",
        ],
        students.map((s) => [
          s.EnrollmentNo,
          s.User.Name,
          s.User.Email,
          s.User.MobileNo ?? "",
          s.ParentMobileNo ?? "",
          s.Department?.Institute?.InstituteCode ?? "",
          s.Department?.DepartmentName ?? "",
          s.CurrentSem ?? "",
          s.ActivityStatusID === ActivityStatusIds.ACTIVE ? "ACTIVE" : "INACTIVE",
        ])
      );
      filename = `mentora_students_${today}.csv`;
    } else if (type === "mentors") {
      const mentors = await prisma.mentors.findMany({
        where: { CollegeID: collegeId },
        orderBy: { User: { Name: "asc" } },
        select: {
          Education: true,
          Description: true,
          User: { select: { Name: true, Email: true, MobileNo: true } },
          Department: {
            select: {
              DepartmentName: true,
              Institute: { select: { InstituteCode: true } },
            },
          },
        },
      });
      csv = buildCsv(
        ["MentorName", "Email", "MobileNo", "InstituteCode", "Department", "Education", "Description"],
        mentors.map((m) => [
          m.User.Name,
          m.User.Email,
          m.User.MobileNo ?? "",
          m.Department?.Institute?.InstituteCode ?? "",
          m.Department?.DepartmentName ?? "",
          m.Education ?? "",
          m.Description ?? "",
        ])
      );
      filename = `mentora_mentors_${today}.csv`;
    } else if (type === "assignments") {
      const rows = await prisma.studentMentors.findMany({
        where: { CollegeID: collegeId },
        orderBy: { FromDate: "desc" },
        select: {
          FromDate: true,
          ToDate: true,
          Student: {
            select: { EnrollmentNo: true, User: { select: { Name: true } } },
          },
          Mentor: { select: { User: { select: { Name: true, Email: true } } } },
        },
      });
      csv = buildCsv(
        ["EnrollmentNo", "StudentName", "MentorName", "MentorEmail", "FromDate", "ToDate"],
        rows.map((r) => [
          r.Student.EnrollmentNo,
          r.Student.User.Name,
          r.Mentor.User.Name,
          r.Mentor.User.Email,
          fmtDate(r.FromDate),
          fmtDate(r.ToDate),
        ])
      );
      filename = `mentora_assignments_${today}.csv`;
    } else if (type === "sessions") {
      const rows = await prisma.mentoringSessions.findMany({
        where: { StudentMentor: { CollegeID: collegeId } },
        orderBy: { DateOfMentoring: "desc" },
        select: {
          DateOfMentoring: true,
          NextMentoringDate: true,
          AttendanceStatusID: true,
          StressLevelID: true,
          LearnerTypeID: true,
          MentoringMeetingAgenda: true,
          IssuesDiscussed: true,
          Description: true,
          StudentMentor: {
            select: {
              Student: { select: { EnrollmentNo: true, User: { select: { Name: true } } } },
              Mentor: { select: { User: { select: { Name: true } } } },
            },
          },
        },
      });
      csv = buildCsv(
        [
          "EnrollmentNo",
          "StudentName",
          "MentorName",
          "DateOfMentoring",
          "NextMentoringDate",
          "Attendance",
          "StressLevel",
          "LearnerType",
          "Agenda",
          "IssuesDiscussed",
          "Feedback",
        ],
        rows.map((s) => [
          s.StudentMentor.Student.EnrollmentNo,
          s.StudentMentor.Student.User.Name,
          s.StudentMentor.Mentor.User.Name,
          fmtDate(s.DateOfMentoring),
          fmtDate(s.NextMentoringDate),
          s.AttendanceStatusID != null ? AttendanceStatusCodeById[s.AttendanceStatusID] ?? "" : "",
          s.StressLevelID != null ? StressLevelCodeById[s.StressLevelID] ?? "" : "",
          s.LearnerTypeID != null ? LearnerTypeCodeById[s.LearnerTypeID] ?? "" : "",
          s.MentoringMeetingAgenda ?? "",
          s.IssuesDiscussed ?? "",
          s.Description ?? "",
        ])
      );
      filename = `mentora_sessions_${today}.csv`;
    } else {
      return NextResponse.json({ error: "Invalid export type" }, { status: 400 });
    }

    await logAuditEvent({
      actorUserId: sessionUser.UserID,
      actorRole: "ADMIN",
      collegeId,
      action: "DATA_EXPORT_DOWNLOADED",
      reason: `Exported ${type} CSV`,
      metadata: { exportType: type },
    });

    return new NextResponse(`\uFEFF${csv}`, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, private, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("Data export error:", err);
    return NextResponse.json({ error: "Failed to export data" }, { status: 500 });
  }
}
