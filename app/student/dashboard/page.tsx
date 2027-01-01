import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Brain,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  Mail,
  Megaphone,
  MessageSquare,
  Mic,
  Users,
} from "lucide-react";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { prisma } from "@/app/lib/prisma";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { Button } from "@/app/components/ui/button";
import {
  ActivityStatusIds,
  AttendanceStatusCodeById,
  AttendanceStatusIds,
} from "@/app/lib/schemaCodes";

export const dynamic = "force-dynamic";

function formatDate(date: Date | null | undefined): string {
  if (!date) return "TBA";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function getCountdownLabel(date: Date | null): string | null {
  if (!date) return null;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date);
  const targetStart = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  );
  const diffDays = Math.round(
    (targetStart.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays > 1) return `In ${diffDays} days`;
  return null;
}

export default async function StudentDashboard() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.Role !== "STUDENT") redirect("/login");

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  const [entitlements, allAssignments, studentData, unreadAnnouncementCount] =
    await Promise.all([
      getCollegeEntitlements(sessionUser.CollegeID),
      prisma.studentMentors.findMany({
        where: {
          CollegeID: sessionUser.CollegeID,
          Student: { UserID: sessionUser.UserID, CollegeID: sessionUser.CollegeID },
        },
        orderBy: { FromDate: "desc" },
        select: {
          StudentMentorID: true,
          FromDate: true,
          ToDate: true,
          Mentor: {
            select: {
              Education: true,
              Department: { select: { DepartmentName: true } },
              User: {
                select: { Name: true, Email: true, ProfileImagePath: true },
              },
            },
          },
        },
      }),
      prisma.students.findFirst({
        where: { UserID: sessionUser.UserID, CollegeID: sessionUser.CollegeID },
        select: {
          StudentID: true,
          ActivityStatusID: true,
        },
      }),
      prisma.notificationOutbox
        .count({
          where: {
            CollegeID: sessionUser.CollegeID,
            Status: "SENT",
            EventType: {
              in: ["MENTOR_ANNOUNCEMENT", "ADMIN_STUDENT_EMAIL", "ADMIN_CUSTOM_EMAIL"],
            },
            RecipientEmail: {
              equals: sessionUser.Email,
              mode: "insensitive",
            },
          },
        })
        .catch(() => 0),
    ]);

  const activeAssignment =
    allAssignments.find((a) => !a.ToDate || a.ToDate > now) ?? null;
  const assignmentIds = allAssignments.map((a) => a.StudentMentorID);
  const mentorData = activeAssignment?.Mentor ?? null;

  const [mentorPhotoUrl, allSessions, pendingIntake] = await Promise.all([
    createSignedProfileImageUrl(mentorData?.User?.ProfileImagePath),
    assignmentIds.length > 0
      ? prisma.mentoringSessions.findMany({
          where: { StudentMentorID: { in: assignmentIds } },
          orderBy: [{ DateOfMentoring: "desc" }, { CreatedAt: "desc" }],
          select: {
            StudentMentoringID: true,
            StudentMentoringSID: true,
            DateOfMentoring: true,
            ScheduledMeetingDate: true,
            NextMentoringDate: true,
            MentoringMeetingAgenda: true,
            IssuesDiscussed: true,
            StaffOpinion: true,
            StudentsOpinion: true,
            AttendanceStatusID: true,
            IsParentPresent: true,
          },
        })
      : Promise.resolve([]),
    studentData && entitlements.features.aiVoiceCheckIn
      ? prisma.preMentoringIntakes.findFirst({
          where: {
            StudentID: studentData.StudentID,
            CollegeID: sessionUser.CollegeID,
            ConsumedSessionID: null,
          },
          orderBy: { CreatedAt: "desc" },
          select: { IntakeID: true },
        })
      : Promise.resolve(null),
  ]);

  // Real attendance breakdown across conducted sessions
  const presentCount = allSessions.filter(
    (s) => s.AttendanceStatusID === AttendanceStatusIds.PRESENT
  ).length;
  const absentCount = allSessions.filter(
    (s) => s.AttendanceStatusID === AttendanceStatusIds.ABSENT
  ).length;
  const pendingCount = allSessions.filter(
    (s) => s.AttendanceStatusID === null
  ).length;
  const conductedCount = presentCount + absentCount;
  const attendancePct =
    conductedCount > 0 ? Math.round((presentCount / conductedCount) * 100) : 0;
  const parentMeetingsCount = allSessions.filter(
    (s) => s.IsParentPresent === 1
  ).length;

  // Real pending feedback sessions (PRESENT and no StudentsOpinion yet)
  const pendingFeedbackSessions = allSessions.filter(
    (s) =>
      s.AttendanceStatusID === AttendanceStatusIds.PRESENT &&
      (!s.StudentsOpinion || s.StudentsOpinion.trim() === "")
  );

  // Real upcoming meeting: earliest future NextMentoringDate OR unconducted ScheduledMeetingDate
  const upcomingCandidates: Array<{ date: Date; agenda: string }> = [];
  for (const s of allSessions) {
    if (s.NextMentoringDate && s.NextMentoringDate >= todayStart) {
      upcomingCandidates.push({
        date: s.NextMentoringDate,
        agenda: "Scheduled follow-up session",
      });
    }
    if (
      !s.DateOfMentoring &&
      s.AttendanceStatusID === null &&
      s.ScheduledMeetingDate &&
      s.ScheduledMeetingDate >= todayStart
    ) {
      upcomingCandidates.push({
        date: s.ScheduledMeetingDate,
        agenda: s.MentoringMeetingAgenda || "Upcoming mentoring session",
      });
    }
  }
  upcomingCandidates.sort((a, b) => a.date.getTime() - b.date.getTime());
  const nextUpcoming = upcomingCandidates[0] ?? null;
  const countdownLabel = getCountdownLabel(nextUpcoming?.date ?? null);

  const recentSessions = allSessions.slice(0, 3);
  const latestConducted =
    allSessions.find((s) => s.DateOfMentoring !== null) ?? null;

  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (attendancePct / 100) * ringCircumference;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-foreground text-3xl font-bold tracking-tight">
            Welcome back, {sessionUser?.Name.trim().split(" ")[0]}
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Here&apos;s an overview of your mentoring progress.
          </p>
        </div>
        {unreadAnnouncementCount > 0 && (
          <Link href="/student/announcements">
            <Button variant="outline" size="sm" className="gap-2">
              <Megaphone className="size-4 text-primary" />
              Announcements ({unreadAnnouncementCount})
            </Button>
          </Link>
        )}
      </header>

      {/* Pending Feedback Reminder Banner */}
      {pendingFeedbackSessions.length > 0 && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="size-10 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
                <MessageSquare className="size-5" />
              </div>
              <div>
                <h3 className="font-bold text-foreground text-sm">
                  {pendingFeedbackSessions.length === 1
                    ? "1 session is waiting for your feedback"
                    : `${pendingFeedbackSessions.length} sessions are waiting for your feedback`}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Share how your recent mentoring session went to help improve future guidance.
                </p>
              </div>
            </div>
            <Link
              href={
                pendingFeedbackSessions.length === 1
                  ? `/student/mentoringhistory/feedback/${pendingFeedbackSessions[0].StudentMentoringSID}`
                  : "/student/mentoringhistory?feedback=pending"
              }
              className="shrink-0"
            >
              <Button size="sm" className="gap-1.5">
                Give Feedback
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Pre-Mentoring Voice Check-In Banner */}
      {entitlements.features.aiVoiceCheckIn && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="size-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <Mic className="size-5" />
              </div>
              <div>
                <h3 className="font-bold text-foreground text-sm sm:text-base">
                  {pendingIntake
                    ? "Pre-Mentoring Voice Brief Submitted"
                    : "Optional: Pre-Mentoring AI Voice Check-In"}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {pendingIntake
                    ? "Your voice summary is ready for your mentor to review during your physical session."
                    : "Share your goals, stress level, and challenges in a 2-minute voice chat before meeting your mentor."}
                </p>
              </div>
            </div>
            <Link href="/student/pre-mentoring">
              <Button
                size="sm"
                variant={pendingIntake ? "outline" : "default"}
                className="gap-2 shrink-0"
              >
                <Mic className="size-4" />
                {pendingIntake ? "View / Retake Brief" : "Start Voice Check-In"}
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-12 gap-6">
        {/* Mentor Profile Card */}
        <Card className="col-span-12 lg:col-span-4">
          <CardContent className="p-6">
            {mentorData ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Badge variant="secondary" className="mb-2">
                      Assigned Mentor
                    </Badge>
                    <h3 className="text-xl font-bold text-foreground truncate">
                      {mentorData.User.Name}
                    </h3>
                    <p className="text-muted-foreground text-sm font-medium truncate">
                      {mentorData.Department?.DepartmentName || "General"}
                    </p>
                  </div>
                  <ProfileAvatar
                    name={mentorData.User.Name}
                    src={mentorPhotoUrl}
                    size="lg"
                    className="size-16 bg-primary text-primary-foreground text-2xl font-bold shrink-0"
                  />
                </div>
                <div className="mt-6 space-y-3">
                  <a
                    href={`mailto:${mentorData.User.Email}`}
                    className="flex items-center gap-3 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <Mail size={16} className="shrink-0" />
                    <span className="text-sm font-medium truncate">
                      {mentorData.User.Email}
                    </span>
                  </a>
                  {mentorData.Education && (
                    <div className="flex items-center gap-3 text-muted-foreground">
                      <GraduationCap size={16} className="shrink-0" />
                      <span className="text-sm font-medium truncate">
                        {mentorData.Education}
                      </span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center text-center py-8">
                <div className="size-16 rounded-full bg-muted flex items-center justify-center mb-4">
                  <GraduationCap size={28} className="text-muted-foreground" />
                </div>
                <h3 className="text-base font-bold text-foreground mb-1">
                  Mentor not assigned yet
                </h3>
                <p className="text-xs text-muted-foreground max-w-xs">
                  Your mentor will be assigned by your college soon. Please check back later.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Next Session Highlight */}
        <Card className="col-span-12 lg:col-span-8 bg-primary text-primary-foreground border-0 shadow-xl relative overflow-hidden">
          <CardContent className="p-8 relative z-10">
            <div className="absolute top-0 right-0 p-8 opacity-10 z-0 pointer-events-none">
              <CalendarDays size={120} />
            </div>
            <div className="relative z-10">
              <div className="flex flex-wrap items-center gap-2.5 mb-6">
                <span className="bg-primary-foreground/20 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest">
                  Next Mentoring Date
                </span>
                {countdownLabel && (
                  <span className="bg-primary-foreground text-primary px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                    {countdownLabel}
                  </span>
                )}
              </div>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                  {nextUpcoming ? formatDate(nextUpcoming.date) : "TBA"}
                </h2>
                <div className="bg-primary-foreground/10 backdrop-blur-md p-5 rounded-2xl border border-primary-foreground/15 max-w-sm">
                  <h4 className="text-[10px] font-bold uppercase mb-1.5 text-primary-foreground/75">
                    Meeting Agenda
                  </h4>
                  <p className="text-sm font-medium leading-relaxed">
                    {nextUpcoming
                      ? nextUpcoming.agenda
                      : "No upcoming mentoring session scheduled yet."}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* My Attendance & Progress Overview */}
        <Card className="col-span-12 lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Attendance &amp; Progress</CardTitle>
            <BarChart3 className="text-muted-foreground" size={18} />
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-muted/50 p-5 rounded-2xl border border-border flex flex-col items-center text-center">
                <div className="relative flex items-center justify-center mb-2">
                  <svg className="size-20 -rotate-90">
                    <circle
                      className="text-border"
                      cx="40"
                      cy="40"
                      fill="transparent"
                      r={ringRadius}
                      stroke="currentColor"
                      strokeWidth="8"
                    />
                    <circle
                      className="text-primary transition-all duration-500"
                      cx="40"
                      cy="40"
                      fill="transparent"
                      r={ringRadius}
                      stroke="currentColor"
                      strokeWidth="8"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={conductedCount > 0 ? ringOffset : ringCircumference}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute text-lg font-bold text-foreground">
                    {conductedCount > 0 ? `${attendancePct}%` : "—"}
                  </span>
                </div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  Attendance Rate
                </p>
              </div>

              <div className="bg-muted/50 p-5 rounded-2xl border border-border flex flex-col items-center justify-center text-center">
                <div className="size-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                  <CheckCircle2 size={20} />
                </div>
                <p className="text-xl font-bold text-foreground">
                  {allSessions.length}
                </p>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mt-0.5">
                  Total Sessions
                </p>
              </div>
            </div>

            {/* Present / Absent / Pending / Parent Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-xl border border-border bg-card p-2.5">
                <p className="text-base font-bold text-emerald-600">
                  {presentCount}
                </p>
                <p className="text-[10px] text-muted-foreground font-semibold uppercase">
                  Present
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-2.5">
                <p className="text-base font-bold text-destructive">
                  {absentCount}
                </p>
                <p className="text-[10px] text-muted-foreground font-semibold uppercase">
                  Absent
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-2.5">
                <p className="text-base font-bold text-amber-600">
                  {pendingCount}
                </p>
                <p className="text-[10px] text-muted-foreground font-semibold uppercase">
                  Pending
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-2.5">
                <p className="text-base font-bold text-foreground">
                  {parentMeetingsCount}
                </p>
                <p className="text-[10px] text-muted-foreground font-semibold uppercase">
                  Parents
                </p>
              </div>
            </div>

            {/* Mentor History Summary */}
            {allAssignments.length > 0 && (
              <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="size-3.5" />
                  Mentor Timeline ({allAssignments.length})
                </p>
                <div className="space-y-1.5">
                  {allAssignments.slice(0, 3).map((a) => {
                    const isCurrent = !a.ToDate || a.ToDate > now;
                    return (
                      <div
                        key={a.StudentMentorID}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-foreground truncate">
                          {a.Mentor.User.Name}
                        </span>
                        <Badge
                          variant={isCurrent ? "success" : "outline"}
                          className="text-[10px] py-0 px-1.5 shrink-0"
                        >
                          {isCurrent
                            ? "Current"
                            : formatDate(a.ToDate)}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-4 rounded-xl bg-muted/50 border border-border">
              <h4 className="text-[10px] font-bold text-muted-foreground uppercase mb-1.5 flex items-center gap-1.5">
                <Brain size={13} /> Latest Mentor Remark
              </h4>
              <p className="text-xs font-medium text-foreground leading-relaxed italic">
                {latestConducted?.StaffOpinion
                  ? `"${latestConducted.StaffOpinion}"`
                  : "No remarks recorded yet."}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Recent Updates (Clickable) */}
        <Card className="col-span-12 lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Sessions</CardTitle>
            <Link
              href="/student/mentoringhistory"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              View All
              <ArrowRight className="size-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {recentSessions.length > 0 ? (
                recentSessions.map((session, index) => {
                  const status =
                    session.AttendanceStatusID != null
                      ? AttendanceStatusCodeById[session.AttendanceStatusID] ?? null
                      : null;
                  return (
                    <Link
                      key={session.StudentMentoringID}
                      href={`/student/mentoringhistory/${session.StudentMentoringSID}`}
                      className={`flex gap-4 p-4 rounded-2xl border hover:shadow-sm transition-all ${
                        index === 0
                          ? "bg-primary/5 border-primary/20 hover:bg-primary/10"
                          : "bg-muted/40 border-border hover:bg-muted/70"
                      }`}
                    >
                      <div
                        className={`size-10 flex-shrink-0 rounded-full flex items-center justify-center ${
                          index === 0
                            ? "bg-primary/20 text-primary"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {index === 0 ? (
                          <CalendarDays size={18} />
                        ) : (
                          <MessageSquare size={18} />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap justify-between items-center gap-2">
                          <h4 className="text-sm font-bold text-foreground truncate">
                            {session.MentoringMeetingAgenda ||
                              (index === 0
                                ? "Latest Mentoring Session"
                                : "Mentoring Session")}
                          </h4>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge
                              variant={
                                status === "PRESENT"
                                  ? "success"
                                  : status === "ABSENT"
                                    ? "destructive"
                                    : "warning"
                              }
                              className="text-[10px]"
                            >
                              {status === "PRESENT"
                                ? "Present"
                                : status === "ABSENT"
                                  ? "Absent"
                                  : "Pending"}
                            </Badge>
                            <span className="text-[11px] font-medium text-muted-foreground">
                              {formatDate(
                                session.DateOfMentoring ??
                                  session.ScheduledMeetingDate
                              )}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {session.IssuesDiscussed ||
                            "Click to view session details."}
                        </p>
                      </div>
                    </Link>
                  );
                })
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="size-14 rounded-full bg-muted flex items-center justify-center mb-3">
                    <MessageSquare className="text-muted-foreground" size={26} />
                  </div>
                  <p className="text-sm font-medium text-muted-foreground">
                    No mentoring sessions recorded yet.
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
