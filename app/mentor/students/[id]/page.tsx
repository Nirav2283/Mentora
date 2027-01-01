import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { createSignedProfileImageUrls } from "@/app/lib/supabaseStorage";
import { redirect, notFound } from "next/navigation";
import {
  StudentDetailView,
  type StudentDetailSession,
} from "@/app/components/StudentDetailView";
import {
  ActivityStatusIds,
  AttendanceStatusCodeById,
  LearnerTypeCodeById,
  SchemaCodes,
  StressLevelCodeById,
  isValidSID,
} from "@/app/lib/schemaCodes";

export const dynamic = "force-dynamic";

export default async function MentorStudentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user || user.Role !== "MENTOR") redirect("/login");

  const { id: rawSid } = await params;
  const studentSid = rawSid?.trim();
  if (!isValidSID(studentSid, SchemaCodes.Student)) notFound();

  const now = new Date();

  const [entitlements, collegeSettings, student] = await Promise.all([
    getCollegeEntitlements(user.CollegeID),
    prisma.collegeSettings
      .findUnique({
        where: { CollegeID: user.CollegeID },
        select: { AttendanceThresholdPct: true },
      })
      .catch(() => null),
    prisma.students.findFirst({
      where: {
        StudentSID: studentSid,
        CollegeID: user.CollegeID,
        StudentMentors: {
          some: { Mentor: { UserID: user.UserID } },
        },
      },
      include: {
        College: { select: { CollegeName: true } },
        Department: {
          select: {
            DepartmentName: true,
            Institute: {
              select: {
                InstituteCode: true,
                InstituteName: true,
                DegreeName: true,
              },
            },
          },
        },
        User: {
          select: {
            Name: true,
            Email: true,
            MobileNo: true,
            ProfileImagePath: true,
          },
        },
        StudentMentors: {
          where: { CollegeID: user.CollegeID },
          orderBy: { FromDate: "desc" },
          include: {
            Mentor: {
              select: {
                MentorSID: true,
                Education: true,
                Feedback: true,
                Department: { select: { DepartmentName: true } },
                User: { select: { Name: true, ProfileImagePath: true } },
              },
            },
            MentoringSessions: {
              orderBy: [{ DateOfMentoring: "desc" }, { CreatedAt: "desc" }],
            },
          },
        },
      },
    }),
  ]);

  if (!student) notFound();

  const activePairing = student.StudentMentors.find(
    (sm) => !sm.ToDate || sm.ToDate > now
  );
  const displayPairing = activePairing ?? student.StudentMentors[0] ?? null;

  const signedUrls = await createSignedProfileImageUrls([
    student.User.ProfileImagePath,
    displayPairing?.Mentor.User.ProfileImagePath ?? null,
    entitlements.features.featCustomBranding ? user.college.LogoPath : null,
  ]);

  const studentPhotoUrl = student.User.ProfileImagePath
    ? signedUrls[student.User.ProfileImagePath] ?? null
    : null;
  const mentorPhotoUrl = displayPairing?.Mentor.User.ProfileImagePath
    ? signedUrls[displayPairing.Mentor.User.ProfileImagePath] ?? null
    : null;
  const collegeLogoUrl =
    entitlements.features.featCustomBranding && user.college.LogoPath
      ? signedUrls[user.college.LogoPath] ?? null
      : null;

  const sessions: StudentDetailSession[] = student.StudentMentors.flatMap((sm) =>
    sm.MentoringSessions.map((s) => ({
      id: s.StudentMentoringID,
      sid: s.StudentMentoringSID,
      dateOfMentoring: s.DateOfMentoring,
      nextMentoringDate: s.NextMentoringDate,
      agenda: s.MentoringMeetingAgenda ?? null,
      issuesDiscussed: s.IssuesDiscussed ?? null,
      description: s.Description ?? null,
      absentRemarks: s.AbsentRemarks ?? null,
      attendanceStatus:
        s.AttendanceStatusID != null
          ? (AttendanceStatusCodeById[s.AttendanceStatusID] as "PRESENT" | "ABSENT") ?? null
          : null,
      learnerType:
        s.LearnerTypeID != null ? LearnerTypeCodeById[s.LearnerTypeID] ?? null : null,
      stressLevel:
        s.StressLevelID != null
          ? (StressLevelCodeById[s.StressLevelID] as "LOW" | "MEDIUM" | "HIGH") ?? null
          : null,
      isParentPresent:
        s.IsParentPresent === 1 ? true : s.IsParentPresent === 0 ? false : null,
      parentName: s.ParentName ?? null,
      parentsOpinion: s.ParentsOpinion ?? null,
      staffOpinion: s.StaffOpinion ?? null,
      studentsOpinion: s.StudentsOpinion ?? null,
      mentorName: sm.Mentor.User.Name,
    }))
  ).sort((a, b) => {
    const aTime = a.dateOfMentoring ? new Date(a.dateOfMentoring).getTime() : 0;
    const bTime = b.dateOfMentoring ? new Date(b.dateOfMentoring).getTime() : 0;
    return bTime - aTime;
  });

  const thresholdPct =
    typeof collegeSettings?.AttendanceThresholdPct === "number" &&
    collegeSettings.AttendanceThresholdPct >= 1 &&
    collegeSettings.AttendanceThresholdPct <= 100
      ? collegeSettings.AttendanceThresholdPct
      : 75;

  return (
    <StudentDetailView
      role="MENTOR"
      collegeName={student.College?.CollegeName || "College"}
      collegeLogoUrl={collegeLogoUrl}
      attendanceThresholdPct={thresholdPct}
      student={{
        sid: student.StudentSID,
        name: student.User.Name,
        email: student.User.Email,
        mobileNo: student.User.MobileNo,
        parentMobileNo: student.ParentMobileNo ?? null,
        enrollmentNo: student.EnrollmentNo,
        currentSem: student.CurrentSem,
        departmentName: student.Department?.DepartmentName || "Unassigned",
        instituteCode: student.Department?.Institute?.InstituteCode ?? null,
        instituteName: student.Department?.Institute?.InstituteName ?? null,
        degreeName: student.Department?.Institute?.DegreeName ?? null,
        description: student.Description ?? null,
        isActive: student.ActivityStatusID === ActivityStatusIds.ACTIVE,
        accountStatus: null,
        photoUrl: studentPhotoUrl,
        createdAt: student.CreatedAt ?? null,
      }}
      mentor={
        displayPairing
          ? {
              sid: displayPairing.Mentor.MentorSID,
              name: displayPairing.Mentor.User.Name,
              departmentName:
                displayPairing.Mentor.Department?.DepartmentName ?? null,
              education: displayPairing.Mentor.Education ?? null,
              feedback: displayPairing.Mentor.Feedback ?? null,
              photoUrl: mentorPhotoUrl,
              fromDate: displayPairing.FromDate,
              toDate: displayPairing.ToDate,
              isActivePairing: Boolean(activePairing),
            }
          : null
      }
      sessions={sessions}
      canPrintRecords={entitlements.features.featPrintRecords}
      canEmail={entitlements.features.featEmailReminders}
      canUseWhatsappAi={entitlements.features.aiWhatsappUpdates}
    />
  );
}
