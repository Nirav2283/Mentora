import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { prisma } from "@/app/lib/prisma";
import { createSignedProfileImageUrls } from "@/app/lib/supabaseStorage";
import {
  AttendanceStatusCodeById,
  LearnerTypeCodeById,
} from "@/app/lib/schemaCodes";
import MentoringHistoryClient, {
  type StudentHistoryRow,
} from "./MentoringHistoryClient";

export const dynamic = "force-dynamic";

export default async function MentoringHistoryPage(props: {
  searchParams?: Promise<{ feedback?: string }>;
}) {
  const searchParams = await props.searchParams;
  const feedbackParam = searchParams?.feedback?.toLowerCase();
  const initialFeedbackFilter: "ALL" | "PENDING" | "SUBMITTED" =
    feedbackParam === "pending"
      ? "PENDING"
      : feedbackParam === "submitted"
        ? "SUBMITTED"
        : "ALL";

  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.Role !== "STUDENT") redirect("/login");

  const [entitlements, student, mentoringData] = await Promise.all([
    getCollegeEntitlements(sessionUser.CollegeID),
    prisma.students.findFirst({
      where: { UserID: sessionUser.UserID, CollegeID: sessionUser.CollegeID },
      select: {
        EnrollmentNo: true,
        CurrentSem: true,
        Department: { select: { DepartmentName: true } },
        College: { select: { CollegeName: true } },
      },
    }),
    prisma.studentMentors.findMany({
      where: {
        CollegeID: sessionUser.CollegeID,
        Student: { UserID: sessionUser.UserID, CollegeID: sessionUser.CollegeID },
      },
      include: {
        Mentor: {
          include: {
            User: { select: { Name: true, ProfileImagePath: true } },
          },
        },
        MentoringSessions: {
          orderBy: [{ DateOfMentoring: "desc" }, { CreatedAt: "desc" }],
        },
      },
    }),
  ]);

  const signedUrlMap = await createSignedProfileImageUrls([
    ...mentoringData.map((md) => md.Mentor.User?.ProfileImagePath),
    entitlements.features.featCustomBranding ? sessionUser.college.LogoPath : null,
  ]);

  const collegeLogoUrl =
    entitlements.features.featCustomBranding && sessionUser.college.LogoPath
      ? signedUrlMap[sessionUser.college.LogoPath] ?? null
      : null;

  const combined = mentoringData
    .flatMap((md) =>
      md.MentoringSessions.map((s) => ({
        sid: s.StudentMentoringSID,
        date: s.DateOfMentoring,
        scheduledDate: s.ScheduledMeetingDate,
        createdAt: s.CreatedAt,
        mentorName: md.Mentor.User.Name,
        mentorPhotoUrl: md.Mentor.User?.ProfileImagePath
          ? signedUrlMap[md.Mentor.User.ProfileImagePath] ?? null
          : null,
        agenda: s.MentoringMeetingAgenda || "Mentoring Session",
        attendanceStatus:
          s.AttendanceStatusID != null
            ? (AttendanceStatusCodeById[s.AttendanceStatusID] as
                | "PRESENT"
                | "ABSENT") ?? null
            : null,
        learnerType:
          s.LearnerTypeID != null
            ? LearnerTypeCodeById[s.LearnerTypeID] ?? null
            : null,
        isParentPresent: s.IsParentPresent === 1,
        hasFeedback: Boolean(s.StudentsOpinion && s.StudentsOpinion.trim() !== ""),
      }))
    )
    .sort((a, b) => {
      const dateA = (a.date ?? a.scheduledDate ?? a.createdAt).getTime();
      const dateB = (b.date ?? b.scheduledDate ?? b.createdAt).getTime();
      return dateB - dateA;
    });

  const conducted = combined.filter((s) => s.attendanceStatus !== null);
  const presentCount = conducted.filter(
    (s) => s.attendanceStatus === "PRESENT"
  ).length;
  const attendanceRate =
    conducted.length > 0
      ? Math.round((presentCount / conducted.length) * 100)
      : null;

  const latestLearnerType =
    combined.find((s) => s.learnerType !== null)?.learnerType ?? null;
  const performanceMap: Record<string, string> = {
    FAST: "Excellent",
    AVERAGE: "Average",
    SLOW: "Needs Support",
    ADVANCED: "Superior",
  };
  const performance = latestLearnerType
    ? performanceMap[latestLearnerType] ?? latestLearnerType
    : "Not Evaluated";

  const rows: StudentHistoryRow[] = combined.map((s) => ({
    sid: s.sid,
    dateIso: s.date ? s.date.toISOString() : null,
    scheduledDateIso: s.scheduledDate ? s.scheduledDate.toISOString() : null,
    mentorName: s.mentorName,
    mentorPhotoUrl: s.mentorPhotoUrl,
    agenda: s.agenda,
    attendanceStatus: s.attendanceStatus,
    isParentPresent: s.isParentPresent,
    hasFeedback: s.hasFeedback,
  }));

  return (
    <MentoringHistoryClient
      sessions={rows}
      initialFeedbackFilter={initialFeedbackFilter}
      attendanceRate={attendanceRate}
      presentCount={presentCount}
      conductedCount={conducted.length}
      performance={performance}
      collegeName={student?.College?.CollegeName || sessionUser.college.CollegeName || "College"}
      collegeLogoUrl={collegeLogoUrl}
      studentSummary={{
        name: sessionUser.Name,
        enrollmentNo: student?.EnrollmentNo || "—",
        departmentName: student?.Department?.DepartmentName || "Unassigned",
        currentSem: student?.CurrentSem ?? null,
      }}
      canPrintRecords={entitlements.features.featPrintRecords}
    />
  );
}
