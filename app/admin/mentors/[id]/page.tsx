import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { createSignedProfileImageUrls } from "@/app/lib/supabaseStorage";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import React from "react";
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Edit,
  GraduationCap,
  Mail,
  MessageSquare,
  Phone,
  Star,
  Users,
} from "lucide-react";
import { Card, CardContent } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { Button } from "@/app/components/ui/button";
import {
  AccountStatusCodeById,
  ActivityStatusIds,
  AttendanceStatusIds,
  SchemaCodes,
  isValidSID,
} from "@/app/lib/schemaCodes";
import MentorDashboardTablesClient from "./MentorDashboardTablesClient";

export const dynamic = "force-dynamic";

function formatShortDate(date: Date | null | undefined): string {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export default async function MentorProfileView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user || user.Role !== "ADMIN") redirect("/login");

  const { id: rawSid } = await params;
  const mentorSid = rawSid?.trim();
  if (!isValidSID(mentorSid, SchemaCodes.Mentor)) notFound();

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [entitlements, mentor] = await Promise.all([
    getCollegeEntitlements(user.CollegeID),
    prisma.mentors.findFirst({
      where: { MentorSID: mentorSid, CollegeID: user.CollegeID },
      include: {
        Department: {
          select: {
            DepartmentName: true,
            Institute: {
              select: {
                InstituteCode: true,
                InstituteName: true,
              },
            },
          },
        },
        User: {
          select: {
            Name: true,
            Email: true,
            MobileNo: true,
            AccountStatusID: true,
            ProfileImagePath: true,
          },
        },
      },
    }),
  ]);
  if (!mentor) notFound();

  const [activeStudentMentors, totalSessionsCount, sessionsThisMonthCount] =
    await Promise.all([
      prisma.studentMentors.findMany({
        where: {
          MentorID: mentor.MentorID,
          CollegeID: user.CollegeID,
          Student: { ActivityStatusID: ActivityStatusIds.ACTIVE },
          OR: [{ ToDate: null }, { ToDate: { gt: now } }],
        },
        select: {
          StudentMentorSID: true,
          FromDate: true,
          ToDate: true,
          Student: {
            select: {
              StudentSID: true,
              EnrollmentNo: true,
              CurrentSem: true,
              Department: { select: { DepartmentName: true } },
              User: { select: { Name: true, ProfileImagePath: true } },
            },
          },
          MentoringSessions: {
            orderBy: [{ DateOfMentoring: "desc" }, { CreatedAt: "desc" }],
            take: 1,
            select: {
              DateOfMentoring: true,
              NextMentoringDate: true,
              AttendanceStatusID: true,
            },
          },
        },
      }),
      prisma.mentoringSessions.count({
        where: {
          StudentMentor: {
            MentorID: mentor.MentorID,
            CollegeID: user.CollegeID,
          },
        },
      }),
      prisma.mentoringSessions.count({
        where: {
          StudentMentor: {
            MentorID: mentor.MentorID,
            CollegeID: user.CollegeID,
          },
          DateOfMentoring: { gte: monthStart },
        },
      }),
    ]);

  const signedUrlMap = await createSignedProfileImageUrls([
    mentor.User?.ProfileImagePath,
    ...activeStudentMentors.map((row) => row.Student.User?.ProfileImagePath),
  ]);
  const mentorPhotoUrl = mentor.User?.ProfileImagePath
    ? signedUrlMap[mentor.User.ProfileImagePath] ?? null
    : null;

  const getDaysRemaining = (toDate: Date | null) => {
    if (!toDate) return null;
    const endDay = new Date(toDate);
    endDay.setHours(0, 0, 0, 0);
    return Math.round(
      (endDay.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
    );
  };

  const upcomingPairingsRaw = activeStudentMentors.filter(
    (sm) => sm.FromDate > todayEnd
  );
  const currentPairings = activeStudentMentors.filter(
    (sm) => sm.FromDate <= todayEnd
  );

  const upcomingMeetingsRaw = currentPairings.filter((sm) => {
    const lastSession = sm.MentoringSessions[0];
    return Boolean(
      lastSession?.NextMentoringDate &&
        lastSession.NextMentoringDate >= todayStart
    );
  });

  const pendingListRaw = currentPairings
    .filter((sm) => {
      const lastSession = sm.MentoringSessions[0];
      if (!lastSession) return true;
      const isAbsent =
        lastSession.AttendanceStatusID === AttendanceStatusIds.ABSENT;
      const isOverdue = Boolean(
        lastSession.NextMentoringDate &&
          lastSession.NextMentoringDate < todayStart
      );
      return isAbsent || isOverdue;
    })
    .sort((a, b) => {
      const aDays = getDaysRemaining(a.ToDate);
      const bDays = getDaysRemaining(b.ToDate);
      const aExpiring = aDays !== null && aDays >= 0 && aDays <= 7;
      const bExpiring = bDays !== null && bDays >= 0 && bDays <= 7;
      if (aExpiring && !bExpiring) return -1;
      if (!aExpiring && bExpiring) return 1;
      if (aExpiring && bExpiring) return (aDays as number) - (bDays as number);
      return 0;
    });

  const completedListRaw = currentPairings
    .filter((sm) => {
      const lastSession = sm.MentoringSessions[0];
      if (!lastSession) return false;
      const isPresent =
        lastSession.AttendanceStatusID === AttendanceStatusIds.PRESENT;
      const isOverdue = Boolean(
        lastSession.NextMentoringDate &&
          lastSession.NextMentoringDate < todayStart
      );
      return isPresent && !isOverdue;
    })
    .sort((a, b) => {
      const aTime = a.MentoringSessions[0]?.DateOfMentoring?.getTime() ?? 0;
      const bTime = b.MentoringSessions[0]?.DateOfMentoring?.getTime() ?? 0;
      return bTime - aTime;
    });

  const upcomingMeetings = upcomingMeetingsRaw.map((sm) => ({
    studentMentorSid: sm.StudentMentorSID,
    studentSid: sm.Student.StudentSID,
    studentName: sm.Student.User.Name,
    enrollmentNo: sm.Student.EnrollmentNo,
    departmentName: sm.Student.Department?.DepartmentName ?? null,
    profileImageUrl: sm.Student.User?.ProfileImagePath
      ? signedUrlMap[sm.Student.User.ProfileImagePath] ?? null
      : null,
    nextMentoringDate: sm.MentoringSessions[0]?.NextMentoringDate
      ? sm.MentoringSessions[0].NextMentoringDate.toISOString()
      : null,
  }));

  const pendingStudents = pendingListRaw.map((sm) => {
    const lastSession = sm.MentoringSessions[0];
    return {
      studentMentorSid: sm.StudentMentorSID,
      studentSid: sm.Student.StudentSID,
      studentName: sm.Student.User.Name,
      enrollmentNo: sm.Student.EnrollmentNo,
      departmentName: sm.Student.Department?.DepartmentName ?? null,
      profileImageUrl: sm.Student.User?.ProfileImagePath
        ? signedUrlMap[sm.Student.User.ProfileImagePath] ?? null
        : null,
      fromDate: sm.FromDate.toISOString(),
      isUnmentored: !lastSession,
      isAbsent: lastSession?.AttendanceStatusID === AttendanceStatusIds.ABSENT,
      missedDate: lastSession?.NextMentoringDate
        ? lastSession.NextMentoringDate.toISOString()
        : null,
      daysRemaining: getDaysRemaining(sm.ToDate),
    };
  });

  const completedStudents = completedListRaw.map((sm) => {
    const lastSession = sm.MentoringSessions[0];
    return {
      studentMentorSid: sm.StudentMentorSID,
      studentSid: sm.Student.StudentSID,
      studentName: sm.Student.User.Name,
      enrollmentNo: sm.Student.EnrollmentNo,
      departmentName: sm.Student.Department?.DepartmentName ?? null,
      profileImageUrl: sm.Student.User?.ProfileImagePath
        ? signedUrlMap[sm.Student.User.ProfileImagePath] ?? null
        : null,
      lastSessionDate: lastSession?.DateOfMentoring
        ? lastSession.DateOfMentoring.toISOString()
        : null,
      nextMentoringDate: lastSession?.NextMentoringDate
        ? lastSession.NextMentoringDate.toISOString()
        : null,
    };
  });

  const upcomingPairings = upcomingPairingsRaw.map((sm) => ({
    studentMentorSid: sm.StudentMentorSID,
    studentSid: sm.Student.StudentSID,
    studentName: sm.Student.User.Name,
    enrollmentNo: sm.Student.EnrollmentNo,
    departmentName: sm.Student.Department?.DepartmentName ?? null,
    currentSem: sm.Student.CurrentSem,
    profileImageUrl: sm.Student.User?.ProfileImagePath
      ? signedUrlMap[sm.Student.User.ProfileImagePath] ?? null
      : null,
    fromDate: sm.FromDate.toISOString(),
  }));

  const accountStatus =
    AccountStatusCodeById[mentor.User.AccountStatusID] ?? "INVITED";
  const activeCount = currentPairings.length;
  const completionPct =
    activeCount > 0 ? Math.round((completedStudents.length / activeCount) * 100) : 0;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link href="/admin/mentors">
          <Button
            variant="ghost"
            size="sm"
            className="gap-2 text-muted-foreground hover:text-foreground -ml-2"
          >
            <ArrowLeft className="size-4" />
            Back to Mentors
          </Button>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {entitlements.features.featEmailReminders && (
            <Link
              href={`/admin/emails?audience=MENTORS&mentorSid=${encodeURIComponent(
                mentor.MentorSID
              )}`}
            >
              <Button variant="outline" size="sm" className="gap-1.5">
                <Mail className="size-4" />
                Email Mentor
              </Button>
            </Link>
          )}
          <Link href={`/admin/mentors/${mentor.MentorSID}/edit`}>
            <Button size="sm" className="gap-1.5">
              <Edit className="size-4" />
              Edit Mentor
            </Button>
          </Link>
        </div>
      </div>

      {/* Profile Header */}
      <Card>
        <CardContent className="p-6 md:p-8 space-y-6">
          <div className="flex flex-col md:flex-row gap-6 items-center md:items-start">
            <ProfileAvatar
              name={mentor.User.Name}
              src={mentorPhotoUrl}
              size="xl"
              className="size-24 rounded-2xl bg-primary text-primary-foreground text-3xl shrink-0"
            />

            <div className="flex-1 min-w-0 text-center md:text-left space-y-3">
              <div className="flex flex-wrap items-center gap-2.5 justify-center md:justify-start">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {mentor.User.Name}
                </h1>
                <Badge
                  variant={
                    accountStatus === "ACTIVE"
                      ? "success"
                      : accountStatus === "SUSPENDED"
                        ? "destructive"
                        : "warning"
                  }
                >
                  {accountStatus}
                </Badge>
                <Badge variant="outline">Faculty Mentor</Badge>
              </div>

              <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="size-4 text-primary shrink-0" />
                  {mentor.Department?.DepartmentName || "Unassigned"}
                </span>
                {mentor.Department?.Institute?.InstituteName && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="size-4 text-primary shrink-0" />
                    {mentor.Department.Institute.InstituteName}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 pt-2 text-sm text-left">
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="size-4 shrink-0" />
                  <span className="font-semibold text-foreground">Mobile:</span>{" "}
                  {mentor.User.MobileNo}
                </p>
                <p className="flex items-center gap-2 text-muted-foreground min-w-0">
                  <Mail className="size-4 shrink-0" />
                  <span className="truncate">{mentor.User.Email}</span>
                </p>
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Star className="size-4 text-amber-500 shrink-0" />
                  <span className="font-semibold text-foreground">Rating:</span>{" "}
                  {mentor.Feedback != null ? `${mentor.Feedback.toFixed(1)} / 5` : "—"}
                </p>
                <p className="flex items-center gap-2 text-muted-foreground">
                  <GraduationCap className="size-4 shrink-0" />
                  <span className="font-semibold text-foreground">Education:</span>{" "}
                  <span className="truncate">{mentor.Education || "—"}</span>
                </p>
                <p className="flex items-center gap-2 text-muted-foreground">
                  <MessageSquare className="size-4 shrink-0" />
                  <span className="font-semibold text-foreground">Sessions:</span>{" "}
                  {totalSessionsCount} total · {sessionsThisMonthCount} this mo.
                </p>
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="size-4 shrink-0" />
                  <span className="font-semibold text-foreground">Joined:</span>{" "}
                  {formatShortDate(mentor.CreatedAt)}
                </p>
              </div>
            </div>
          </div>

          {/* Workload Completion Bar + Bio */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-5 border-t border-border">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-muted-foreground">
                  Mentoring Completion Progress
                </span>
                <span className="font-bold text-foreground">
                  {completedStudents.length}/{activeCount} mentees ({completionPct}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    completionPct >= 80
                      ? "bg-emerald-500"
                      : completionPct >= 40
                        ? "bg-amber-500"
                        : "bg-destructive"
                  }`}
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                Bio / Notes
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap break-words">
                {mentor.Description?.trim() || "No bio or notes provided."}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <div className="size-12 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
              <CheckCircle2 className="size-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground font-medium">
                Completed Students
              </p>
              <h2 className="text-2xl font-bold text-emerald-600">
                {completedStudents.length}
              </h2>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <div className="size-12 rounded-full bg-muted flex items-center justify-center text-foreground">
              <Clock className="size-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground font-medium">
                Upcoming Pairings
              </p>
              <h2 className="text-2xl font-bold text-foreground">
                {upcomingPairings.length}
              </h2>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <div className="size-12 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
              <Users className="size-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground font-medium">
                Pending Meetings
              </p>
              <h2 className="text-2xl font-bold text-amber-600">
                {pendingStudents.length}
              </h2>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <div className="size-12 rounded-full bg-muted flex items-center justify-center text-foreground">
              <Calendar className="size-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground font-medium">
                Upcoming Meetings
              </p>
              <h2 className="text-2xl font-bold text-foreground">
                {upcomingMeetings.length}
              </h2>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Mentor Dashboard Tables */}
      <MentorDashboardTablesClient
        upcomingMeetings={upcomingMeetings}
        pendingStudents={pendingStudents}
        completedStudents={completedStudents}
        upcomingPairings={upcomingPairings}
      />
    </div>
  );
}
