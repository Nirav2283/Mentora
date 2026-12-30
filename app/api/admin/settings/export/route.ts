import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import {
  ActivityStatusIds,
  AttendanceStatusCodeById,
  LearnerTypeCodeById,
  StressLevelCodeById,
} from "@/app/lib/schemaCodes";

export const dynamic = "force-dynamic";

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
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

    return new NextResponse(`\uFEFF${csv}`, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Data export error:", err);
    return NextResponse.json({ error: "Failed to export data" }, { status: 500 });
  }
}
