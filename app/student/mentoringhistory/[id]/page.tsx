import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import {
  ArrowLeft,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  HeartPulse,
  MessageCircle,
  MessageSquare,
  Rocket,
  UserCheck,
  UserX,
  Users,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import {
  AttendanceStatusCodeById,
  LearnerTypeCodeById,
  SchemaCodes,
  StressLevelCodeById,
  isValidSID,
} from "@/app/lib/schemaCodes";

export const dynamic = "force-dynamic";

function formatDate(date: Date | null | undefined): string {
  if (!date) return "Not scheduled";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function formatDateTime(date: Date | null | undefined): string {
  if (!date) return "—";
  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function formatEnumLabel(value: string | null | undefined): string {
  if (!value) return "N/A";
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getRelativeFollowUp(date: Date | null | undefined): {
  label: string;
  variant: "secondary" | "warning" | "destructive" | "success";
} | null {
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
  if (diffDays === 0) return { label: "Scheduled for today", variant: "warning" };
  if (diffDays === 1) return { label: "Tomorrow", variant: "secondary" };
  if (diffDays > 1) return { label: `In ${diffDays} days`, variant: "secondary" };
  const overdue = Math.abs(diffDays);
  return {
    label: `${overdue} day${overdue === 1 ? "" : "s"} ago`,
    variant: "destructive",
  };
}

function ErrorState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-center justify-center py-16">
      <Card className="w-full max-w-md">
        <CardContent className="p-8 text-center space-y-4">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <AlertCircle className="size-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-foreground">{title}</h2>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          <Link href="/student/mentoringhistory" className="inline-block pt-1">
            <Button className="gap-2">
              <ArrowLeft className="size-4" />
              Back to History
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export default async function MentoringSessionDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user || user.Role !== "STUDENT") redirect("/login");

  const { id: rawSid } = await params;
  const sessionSid = rawSid?.trim();

  if (!isValidSID(sessionSid, SchemaCodes.MentoringSession)) {
    return (
      <ErrorState
        title="Invalid Session Link"
        description="The mentoring session link appears to be invalid or incomplete."
      />
    );
  }

  const [rawSession, siblingSessions] = await Promise.all([
    prisma.mentoringSessions.findFirst({
      where: {
        StudentMentoringSID: sessionSid,
        StudentMentor: {
          CollegeID: user.CollegeID,
          Student: { UserID: user.UserID, CollegeID: user.CollegeID },
        },
      },
      include: {
        StudentMentor: {
          include: {
            Student: {
              select: {
                EnrollmentNo: true,
                CurrentSem: true,
                User: { select: { Name: true } },
                Department: { select: { DepartmentName: true } },
              },
            },
            Mentor: {
              select: {
                Education: true,
                User: { select: { Name: true, ProfileImagePath: true } },
                Department: { select: { DepartmentName: true } },
              },
            },
          },
        },
      },
    }),
    prisma.mentoringSessions.findMany({
      where: {
        StudentMentor: {
          CollegeID: user.CollegeID,
          Student: { UserID: user.UserID, CollegeID: user.CollegeID },
        },
      },
      orderBy: [{ DateOfMentoring: "asc" }, { CreatedAt: "asc" }],
      select: { StudentMentoringSID: true },
    }),
  ]);

  if (!rawSession) {
    return (
      <ErrorState
        title="Session Not Found"
        description="This mentoring session does not exist or you do not have access to view it."
      />
    );
  }

  const attendanceStatus =
    rawSession.AttendanceStatusID != null
      ? AttendanceStatusCodeById[rawSession.AttendanceStatusID] ?? null
      : null;
  const learnerType =
    rawSession.LearnerTypeID != null
      ? LearnerTypeCodeById[rawSession.LearnerTypeID] ?? null
      : null;
  const stressLevel =
    rawSession.StressLevelID != null
      ? StressLevelCodeById[rawSession.StressLevelID] ?? null
      : null;

  const mentor = rawSession.StudentMentor.Mentor;
  const student = rawSession.StudentMentor.Student;
  const mentorName = mentor.User.Name;
  const mentorPhotoUrl = mentor.User.ProfileImagePath
    ? await createSignedProfileImageUrl(mentor.User.ProfileImagePath)
    : null;

  // Previous / Next navigation order (chronological)
  const currentIdx = siblingSessions.findIndex(
    (s) => s.StudentMentoringSID === rawSession.StudentMentoringSID
  );
  const sessionNumber = currentIdx >= 0 ? currentIdx + 1 : null;
  const totalSessions = siblingSessions.length;
  const prevSid =
    currentIdx > 0 ? siblingSessions[currentIdx - 1].StudentMentoringSID : null;
  const nextSid =
    currentIdx >= 0 && currentIdx < totalSessions - 1
      ? siblingSessions[currentIdx + 1].StudentMentoringSID
      : null;

  const isPresent = attendanceStatus === "PRESENT";
  const isAbsent = attendanceStatus === "ABSENT";
  const isConducted = Boolean(rawSession.DateOfMentoring && attendanceStatus);
  const canGiveFeedback = isPresent && !rawSession.StudentsOpinion;
  const hasParentInfo =
    rawSession.IsParentPresent === 1 || Boolean(rawSession.ParentsOpinion);
  const followUpMeta = getRelativeFollowUp(rawSession.NextMentoringDate);

  const stressLevelMeta =
    stressLevel === "HIGH"
      ? { label: "High", badgeVariant: "destructive" as const, barClass: "bg-destructive w-full", hint: "Follow-up support recommended" }
      : stressLevel === "MEDIUM"
        ? { label: "Medium", badgeVariant: "warning" as const, barClass: "bg-amber-500 w-2/3", hint: "Moderate academic or personal load" }
        : stressLevel === "LOW"
          ? { label: "Low", badgeVariant: "success" as const, barClass: "bg-emerald-500 w-1/3", hint: "Comfortable and balanced" }
          : { label: "Not Recorded", badgeVariant: "outline" as const, barClass: "bg-muted-foreground/20 w-0", hint: "No stress level logged for this session" };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fade-in">
      {/* Top Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link href="/student/mentoringhistory">
          <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground -ml-2">
            <ArrowLeft className="size-4" />
            Back to Mentoring History
          </Button>
        </Link>

        {totalSessions > 1 && (
          <div className="flex items-center gap-2">
            {prevSid ? (
              <Link href={`/student/mentoringhistory/${prevSid}`}>
                <Button variant="outline" size="sm" className="gap-1">
                  <ChevronLeft className="size-4" />
                  Previous
                </Button>
              </Link>
            ) : (
              <Button variant="outline" size="sm" disabled className="gap-1">
                <ChevronLeft className="size-4" />
                Previous
              </Button>
            )}
            <span className="text-xs font-medium text-muted-foreground px-1">
              {sessionNumber} / {totalSessions}
            </span>
            {nextSid ? (
              <Link href={`/student/mentoringhistory/${nextSid}`}>
                <Button variant="outline" size="sm" className="gap-1">
                  Next
                  <ChevronRight className="size-4" />
                </Button>
              </Link>
            ) : (
              <Button variant="outline" size="sm" disabled className="gap-1">
                Next
                <ChevronRight className="size-4" />
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Hero Summary Card */}
      <Card>
        <CardContent className="p-6 md:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {sessionNumber && (
                  <Badge variant="outline" className="text-[11px] font-semibold">
                    Session #{sessionNumber}
                  </Badge>
                )}
                {isPresent ? (
                  <Badge variant="success">Completed · Present</Badge>
                ) : isAbsent ? (
                  <Badge variant="destructive">Absent</Badge>
                ) : isConducted ? (
                  <Badge variant="secondary">Completed</Badge>
                ) : (
                  <Badge variant="warning">Scheduled</Badge>
                )}
                {rawSession.StudentsOpinion && (
                  <Badge variant="secondary" className="gap-1">
                    <CheckCircle2 className="size-3 text-emerald-600" />
                    Feedback Submitted
                  </Badge>
                )}
              </div>

              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground leading-tight">
                {rawSession.MentoringMeetingAgenda || "Mentoring Session"}
              </h1>

              <p className="text-sm text-muted-foreground">
                {student.User.Name} ·{" "}
                <span className="font-mono text-foreground font-medium">
                  {student.EnrollmentNo}
                </span>
                {student.Department?.DepartmentName
                  ? ` · ${student.Department.DepartmentName}`
                  : ""}
                {student.CurrentSem ? ` · Sem ${student.CurrentSem}` : ""}
              </p>
            </div>

            {canGiveFeedback && (
              <Link
                href={`/student/mentoringhistory/feedback/${rawSession.StudentMentoringSID}`}
                className="shrink-0"
              >
                <Button className="gap-2">
                  <MessageSquare className="size-4" />
                  Give Feedback
                </Button>
              </Link>
            )}
          </div>

          {/* 4-Column Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-border">
            <div className="flex items-center gap-3.5 rounded-xl bg-muted/40 p-3.5">
              <div className="size-10 rounded-lg bg-card border border-border flex items-center justify-center shrink-0">
                <Calendar className="size-4 text-foreground" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  Session Date
                </p>
                <p className="text-sm font-bold text-foreground truncate">
                  {rawSession.DateOfMentoring
                    ? formatDate(rawSession.DateOfMentoring)
                    : rawSession.ScheduledMeetingDate
                      ? formatDate(rawSession.ScheduledMeetingDate)
                      : "TBA"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-xl bg-muted/40 p-3.5">
              <div
                className={`size-10 rounded-lg border flex items-center justify-center shrink-0 ${
                  isPresent
                    ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                    : isAbsent
                      ? "bg-red-50 border-red-200 text-red-600"
                      : "bg-amber-50 border-amber-200 text-amber-600"
                }`}
              >
                {isPresent ? (
                  <UserCheck className="size-4" />
                ) : isAbsent ? (
                  <UserX className="size-4" />
                ) : (
                  <Clock className="size-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  Attendance
                </p>
                <p className="text-sm font-bold text-foreground truncate">
                  {attendanceStatus ? formatEnumLabel(attendanceStatus) : "Pending"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-xl bg-muted/40 p-3.5">
              <div className="size-10 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 text-amber-600">
                <Rocket className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  Learner Type
                </p>
                <p className="text-sm font-bold text-foreground truncate">
                  {formatEnumLabel(learnerType)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-xl bg-muted/40 p-3.5">
              <div className="size-10 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 text-foreground">
                <Users className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  Parent Attended
                </p>
                <p className="text-sm font-bold text-foreground truncate">
                  {rawSession.IsParentPresent === 1
                    ? rawSession.ParentName || "Yes"
                    : "No"}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2/3 */}
        <div className="lg:col-span-2 space-y-6">
          {/* Session Overview */}
          <Card>
            <CardHeader className="border-b border-border bg-muted/30 flex-row items-center gap-2.5 py-4">
              <FileText className="size-4 text-primary" />
              <CardTitle className="text-base">Discussion Summary</CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div>
                <h4 className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Meeting Agenda
                </h4>
                <p className="text-base font-semibold text-foreground leading-snug">
                  {rawSession.MentoringMeetingAgenda || "No agenda provided."}
                </p>
              </div>

              <div className="pt-5 border-t border-border">
                <h4 className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-2">
                  Issues &amp; Topics Discussed
                </h4>
                <div className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">
                  {rawSession.IssuesDiscussed || "No discussion details were recorded for this session."}
                </div>
              </div>

              {rawSession.Description && (
                <div className="pt-5 border-t border-border">
                  <h4 className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-2">
                    Additional Notes
                  </h4>
                  <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                    {rawSession.Description}
                  </p>
                </div>
              )}

              {(isAbsent || rawSession.AbsentRemarks) && rawSession.AbsentRemarks && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
                  <h4 className="text-[11px] font-bold text-destructive uppercase tracking-wider mb-1">
                    Absence Remarks
                  </h4>
                  <p className="text-sm text-foreground leading-relaxed">
                    {rawSession.AbsentRemarks}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Mentor Insights */}
          <Card>
            <CardHeader className="border-b border-border bg-muted/30 flex-row items-center gap-2.5 py-4">
              <MessageCircle className="size-4 text-primary" />
              <CardTitle className="text-base">Mentor Remarks</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="rounded-xl bg-muted/50 border-l-4 border-primary p-5">
                <p className="text-sm text-foreground italic leading-relaxed whitespace-pre-wrap">
                  {rawSession.StaffOpinion
                    ? `"${rawSession.StaffOpinion}"`
                    : "No remarks recorded by your mentor for this session."}
                </p>
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                — {mentorName}
              </p>
            </CardContent>
          </Card>

          {/* Parent Participation (shown only when present/recorded) */}
          {hasParentInfo && (
            <Card>
              <CardHeader className="border-b border-border bg-muted/30 flex-row items-center gap-2.5 py-4">
                <Users className="size-4 text-primary" />
                <CardTitle className="text-base">Parent Participation</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                      Parent / Guardian
                    </p>
                    <p className="text-sm font-semibold text-foreground mt-0.5">
                      {rawSession.ParentName || "Attended"}
                    </p>
                  </div>
                  <Badge variant="success">Present</Badge>
                </div>
                {rawSession.ParentsOpinion && (
                  <div className="rounded-xl bg-muted/40 border border-border p-4">
                    <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1">
                      Parent Feedback
                    </p>
                    <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                      {rawSession.ParentsOpinion}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Student's Own Feedback */}
          <Card>
            <CardHeader className="border-b border-border bg-muted/30 flex-row items-center justify-between py-4">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="size-4 text-primary" />
                <CardTitle className="text-base">Your Feedback</CardTitle>
              </div>
              {rawSession.StudentsOpinion && (
                <Badge variant="success">Submitted</Badge>
              )}
            </CardHeader>
            <CardContent className="p-6">
              {rawSession.StudentsOpinion ? (
                <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                  {rawSession.StudentsOpinion}
                </p>
              ) : isPresent ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Share your experience from this session
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Your feedback helps improve future mentoring sessions.
                    </p>
                  </div>
                  <Link
                    href={`/student/mentoringhistory/feedback/${rawSession.StudentMentoringSID}`}
                    className="shrink-0"
                  >
                    <Button size="sm" className="gap-2">
                      <MessageSquare className="size-4" />
                      Give Feedback
                    </Button>
                  </Link>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Feedback is available once your attendance is marked Present.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right 1/3 Sidebar */}
        <div className="space-y-6">
          {/* Next Follow-up Card */}
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <CalendarClock className="size-4 text-primary" />
                  Next Follow-up
                </div>
                {followUpMeta && (
                  <Badge variant={followUpMeta.variant} className="text-[10px]">
                    {followUpMeta.label}
                  </Badge>
                )}
              </div>
              <p className="text-2xl font-bold text-foreground">
                {formatDate(rawSession.NextMentoringDate)}
              </p>
              <p className="text-xs text-muted-foreground">
                {rawSession.NextMentoringDate
                  ? "Prepare your updates or questions ahead of your next mentoring session."
                  : "Your mentor has not scheduled a follow-up date for this session yet."}
              </p>
            </CardContent>
          </Card>

          {/* Mentor Info Card */}
          <Card>
            <CardHeader className="border-b border-border py-4">
              <CardTitle className="text-sm uppercase tracking-wider text-muted-foreground font-bold">
                Mentor Details
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <ProfileAvatar
                  name={mentorName}
                  src={mentorPhotoUrl}
                  className="size-12"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">
                    {mentorName}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {mentor.Department?.DepartmentName || "Faculty Mentor"}
                  </p>
                </div>
              </div>
              {mentor.Education && (
                <div className="flex items-center gap-2 pt-3 border-t border-border text-xs text-muted-foreground">
                  <GraduationCap className="size-4 shrink-0" />
                  <span>{mentor.Education}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Stress Level Card */}
          <Card>
            <CardHeader className="border-b border-border py-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-2">
                  <HeartPulse className="size-4 text-primary" />
                  Stress Level
                </CardTitle>
                <Badge variant={stressLevelMeta.badgeVariant}>
                  {stressLevelMeta.label}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${stressLevelMeta.barClass}`}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {stressLevelMeta.hint}
              </p>
            </CardContent>
          </Card>

          {/* Schedule Metadata */}
          <Card>
            <CardHeader className="border-b border-border py-4">
              <CardTitle className="text-sm uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-2">
                <Clock className="size-4 text-primary" />
                Session Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Scheduled Date</span>
                <span className="font-semibold text-foreground">
                  {rawSession.ScheduledMeetingDate
                    ? formatDate(rawSession.ScheduledMeetingDate)
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Conducted Date</span>
                <span className="font-semibold text-foreground">
                  {rawSession.DateOfMentoring
                    ? formatDate(rawSession.DateOfMentoring)
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
                <span className="text-muted-foreground">Logged At</span>
                <span className="font-medium text-foreground text-right">
                  {formatDateTime(rawSession.CreatedAt)}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
