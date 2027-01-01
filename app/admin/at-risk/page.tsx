import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { createSignedProfileImageUrls } from "@/app/lib/supabaseStorage";
import {
  ActivityStatusIds,
  AttendanceStatusIds,
  StressLevelIds,
} from "@/app/lib/schemaCodes";
import AtRiskClient, { type AtRiskStudentRow } from "./AtRiskClient";

export const dynamic = "force-dynamic";

export default async function AtRiskWatchlistPage() {
  const user = await getSessionUser();
  if (!user || user.Role !== "ADMIN") redirect("/login");

  const CollegeID = user.CollegeID;
  const now = new Date();

  const [entitlements, collegeSettings, departments, students] =
    await Promise.all([
      getCollegeEntitlements(CollegeID),
      prisma.collegeSettings
        .findUnique({
          where: { CollegeID },
          select: { AttendanceThresholdPct: true },
        })
        .catch(() => null),
      prisma.departments.findMany({
        where: { CollegeID, ActivityStatusID: ActivityStatusIds.ACTIVE },
        orderBy: { DepartmentName: "asc" },
        select: { DepartmentSID: true, DepartmentName: true },
      }),
      prisma.students.findMany({
        where: { CollegeID, ActivityStatusID: ActivityStatusIds.ACTIVE },
        orderBy: { User: { Name: "asc" } },
        select: {
          StudentSID: true,
          EnrollmentNo: true,
          CurrentSem: true,
          User: {
            select: {
              Name: true,
              Email: true,
              ProfileImagePath: true,
            },
          },
          Department: {
            select: {
              DepartmentSID: true,
              DepartmentName: true,
            },
          },
          StudentMentors: {
            orderBy: { FromDate: "desc" },
            select: {
              ToDate: true,
              Mentor: {
                select: {
                  User: { select: { Name: true } },
                },
              },
              MentoringSessions: {
                where: {
                  OR: [
                    { DateOfMentoring: { not: null } },
                    { AttendanceStatusID: { not: null } },
                  ],
                },
                orderBy: [{ DateOfMentoring: "desc" }, { CreatedAt: "desc" }],
                select: {
                  DateOfMentoring: true,
                  AttendanceStatusID: true,
                  StressLevelID: true,
                  CreatedAt: true,
                },
              },
            },
          },
        },
      }),
    ]);

  const thresholdPct =
    typeof collegeSettings?.AttendanceThresholdPct === "number" &&
    collegeSettings.AttendanceThresholdPct >= 1 &&
    collegeSettings.AttendanceThresholdPct <= 100
      ? collegeSettings.AttendanceThresholdPct
      : 75;

  type ComputedStudent = Omit<AtRiskStudentRow, "profileImageUrl"> & {
    profileImagePath: string | null;
  };

  const flagged: ComputedStudent[] = [];

  for (const s of students) {
    const allSessions = s.StudentMentors.flatMap((sm) => sm.MentoringSessions);
    allSessions.sort((a, b) => {
      const aTime = (a.DateOfMentoring ?? a.CreatedAt).getTime();
      const bTime = (b.DateOfMentoring ?? b.CreatedAt).getTime();
      return bTime - aTime;
    });

    const conducted = allSessions.filter((x) => x.AttendanceStatusID !== null);
    if (conducted.length === 0 && allSessions.length === 0) continue;

    const totalConducted = conducted.length;
    const presentCount = conducted.filter(
      (x) => x.AttendanceStatusID === AttendanceStatusIds.PRESENT
    ).length;
    const attendancePct =
      totalConducted > 0 ? Math.round((presentCount / totalConducted) * 100) : null;

    let consecutiveAbsences = 0;
    for (const sess of conducted) {
      if (sess.AttendanceStatusID === AttendanceStatusIds.ABSENT) {
        consecutiveAbsences += 1;
      } else {
        break;
      }
    }

    const latestSession = allSessions[0] ?? null;
    const isHighStress = latestSession?.StressLevelID === StressLevelIds.HIGH;
    const isConsecutiveAbsent = consecutiveAbsences >= 2;
    const isLowAttendance =
      attendancePct !== null && attendancePct < thresholdPct;

    if (!isHighStress && !isConsecutiveAbsent && !isLowAttendance) continue;

    const activeAssignment = s.StudentMentors.find(
      (sm) => !sm.ToDate || sm.ToDate > now
    );

    const reasons: Array<"HIGH_STRESS" | "CONSECUTIVE_ABSENT" | "LOW_ATTENDANCE"> =
      [];
    if (isHighStress) reasons.push("HIGH_STRESS");
    if (isConsecutiveAbsent) reasons.push("CONSECUTIVE_ABSENT");
    if (isLowAttendance) reasons.push("LOW_ATTENDANCE");

    const riskScore =
      (isHighStress ? 3 : 0) +
      (isConsecutiveAbsent ? 2 : 0) +
      (isLowAttendance ? 1 : 0);

    flagged.push({
      studentSid: s.StudentSID,
      name: s.User.Name,
      email: s.User.Email,
      enrollmentNo: s.EnrollmentNo,
      currentSem: s.CurrentSem,
      departmentSid: s.Department?.DepartmentSID ?? "",
      departmentName: s.Department?.DepartmentName ?? "Unassigned",
      mentorName: activeAssignment?.Mentor.User.Name ?? null,
      attendancePct,
      totalSessions: totalConducted,
      presentSessions: presentCount,
      consecutiveAbsences,
      latestStressHigh: isHighStress,
      lastSessionDate: latestSession?.DateOfMentoring
        ? latestSession.DateOfMentoring.toISOString().slice(0, 10)
        : null,
      reasons,
      riskScore,
      profileImagePath: s.User.ProfileImagePath ?? null,
    });
  }

  flagged.sort(
    (a, b) =>
      b.riskScore - a.riskScore ||
      (a.attendancePct ?? 100) - (b.attendancePct ?? 100) ||
      a.name.localeCompare(b.name)
  );

  const signedUrlMap = await createSignedProfileImageUrls(
    flagged.map((f) => f.profileImagePath)
  );

  const rows: AtRiskStudentRow[] = flagged.map(({ profileImagePath, ...rest }) => ({
    ...rest,
    profileImageUrl: profileImagePath
      ? signedUrlMap[profileImagePath] ?? null
      : null,
  }));

  const semesters = Array.from(
    new Set(
      rows
        .map((r) => r.currentSem)
        .filter((sem): sem is number => sem !== null && sem !== undefined)
    )
  ).sort((a, b) => a - b);

  return (
    <AtRiskClient
      students={rows}
      departments={departments.map((d) => ({
        sid: d.DepartmentSID,
        name: d.DepartmentName,
      }))}
      semesters={semesters}
      thresholdPct={thresholdPct}
      canEmail={entitlements.features.featEmailReminders}
    />
  );
}
