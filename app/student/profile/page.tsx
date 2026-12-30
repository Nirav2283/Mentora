import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  FileText,
  GraduationCap,
  History,
  IdCard,
  Info,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserCheck,
} from "lucide-react";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { ActivityStatusIds, AttendanceStatusIds } from "@/app/lib/schemaCodes";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";

export const dynamic = "force-dynamic";

function formatShortDate(date: Date | null | undefined): string {
  if (!date) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function FieldRow({
  label,
  value,
  mono = false,
  className = "",
}: {
  label: string;
  value: string | number | null | undefined;
  mono?: boolean;
  className?: string;
}) {
  const display =
    value === null || value === undefined || String(value).trim() === ""
      ? "—"
      : String(value);

  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        className={`mt-1 text-sm font-semibold text-foreground break-words [overflow-wrap:anywhere] ${
          mono ? "font-mono" : ""
        }`}
      >
        {display}
      </p>
    </div>
  );
}

export default async function StudentProfile() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.Role !== "STUDENT") {
    redirect("/login");
  }

  const [student, profilePhotoUrl, passwordRow, googleRow] = await Promise.all([
    prisma.students.findFirst({
      where: {
        UserID: sessionUser.UserID,
        CollegeID: sessionUser.CollegeID,
      },
      select: {
        StudentID: true,
        EnrollmentNo: true,
        CurrentSem: true,
        ParentMobileNo: true,
        Description: true,
        ActivityStatusID: true,
        College: {
          select: {
            CollegeName: true,
            CollegeCode: true,
          },
        },
        Department: {
          select: {
            DepartmentName: true,
            Institute: {
              select: {
                InstituteName: true,
              },
            },
          },
        },
      },
    }),
    createSignedProfileImageUrl(sessionUser.ProfileImagePath),
    prisma.userPasswords.findUnique({
      where: { UserID: sessionUser.UserID },
      select: { UserPasswordID: true },
    }),
    prisma.userGoogleAccounts.findUnique({
      where: { UserID: sessionUser.UserID },
      select: { UserGoogleAccountID: true },
    }),
  ]);

  const now = new Date();

  const [activeAssignment, sessions] = student
    ? await Promise.all([
        prisma.studentMentors.findFirst({
          where: {
            StudentID: student.StudentID,
            CollegeID: sessionUser.CollegeID,
            OR: [{ ToDate: null }, { ToDate: { gte: now } }],
          },
          orderBy: { FromDate: "desc" },
          select: {
            FromDate: true,
            Mentor: {
              select: {
                Education: true,
                Description: true,
                Department: { select: { DepartmentName: true } },
                User: {
                  select: {
                    Name: true,
                    Email: true,
                    MobileNo: true,
                    ProfileImagePath: true,
                  },
                },
              },
            },
          },
        }),
        prisma.mentoringSessions.findMany({
          where: {
            StudentMentor: {
              StudentID: student.StudentID,
              CollegeID: sessionUser.CollegeID,
            },
          },
          orderBy: { DateOfMentoring: "desc" },
          select: {
            DateOfMentoring: true,
            ScheduledMeetingDate: true,
            NextMentoringDate: true,
            AttendanceStatusID: true,
          },
        }),
      ])
    : [null, []];

  const mentorPhotoUrl = activeAssignment?.Mentor.User.ProfileImagePath
    ? await createSignedProfileImageUrl(
        activeAssignment.Mentor.User.ProfileImagePath
      )
    : null;

  const totalSessions = sessions.length;
  const attendedSessions = sessions.filter(
    (s) => s.AttendanceStatusID === AttendanceStatusIds.PRESENT
  ).length;
  const lastSessionDate =
    sessions.find((s) => s.DateOfMentoring)?.DateOfMentoring ?? null;
  const upcomingDates = sessions
    .flatMap((s) => [s.NextMentoringDate, s.ScheduledMeetingDate])
    .filter((d): d is Date => Boolean(d && d >= now))
    .sort((a, b) => a.getTime() - b.getTime());
  const nextMeetingDate = upcomingDates[0] ?? null;

  const isActive =
    (student?.ActivityStatusID ?? ActivityStatusIds.ACTIVE) ===
    ActivityStatusIds.ACTIVE;
  const hasPassword = Boolean(passwordRow);
  const hasGoogle = Boolean(googleRow);

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-12 animate-fade-in">
      {/* Page Header / Profile Summary Card */}
      <Card className="rounded-2xl border-border shadow-sm">
        <CardContent className="p-6 md:p-8">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <ProfileAvatar
              name={sessionUser.Name}
              src={profilePhotoUrl}
              size="xl"
              className="size-24 sm:size-28 rounded-2xl bg-amber-50 border border-amber-200 text-3xl font-bold text-amber-700 shrink-0"
            />
            <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground break-words">
                  {sessionUser.Name}
                </h1>
                <Badge variant={isActive ? "success" : "secondary"}>
                  {isActive ? "Active" : "Inactive"}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <IdCard className="size-4 text-primary shrink-0" />
                  <span className="font-mono font-semibold text-foreground">
                    {student?.EnrollmentNo || "—"}
                  </span>
                </span>
                {student?.Department?.DepartmentName && (
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap className="size-4 text-primary shrink-0" />
                    <span>{student.Department.DepartmentName}</span>
                  </span>
                )}
                {student?.CurrentSem != null && (
                  <Badge variant="outline" className="font-medium">
                    Semester {student.CurrentSem}
                  </Badge>
                )}
              </div>

              <div className="pt-1 flex items-center justify-center sm:justify-start gap-1.5 text-xs text-muted-foreground">
                <Info className="size-3.5 shrink-0" />
                <span>
                  Profile photo, contact details, and academic records are
                  read-only and managed by your College Admin.
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 min-w-0 space-y-6">
          {/* Personal & Contact Details */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="size-4 text-primary" />
                Personal & Contact Details
              </CardTitle>
              <CardDescription>
                Read-only details registered with your institution.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <FieldRow label="Full Name" value={sessionUser.Name} />
              <FieldRow label="Mobile Number" value={sessionUser.MobileNo} />
              <FieldRow
                label="Email Address"
                value={sessionUser.Email}
                className="sm:col-span-2"
              />
              <FieldRow
                label="Parent / Guardian Mobile"
                value={student?.ParentMobileNo}
              />
              <FieldRow
                label="Account Status"
                value={isActive ? "Active" : "Inactive"}
              />
            </CardContent>
          </Card>

          {/* Academic Information */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <GraduationCap className="size-4 text-primary" />
                Academic Information
              </CardTitle>
              <CardDescription>
                Contact your College Admin or Mentor if any detail needs
                correction.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <FieldRow
                label="College / Institution"
                value={student?.College?.CollegeName}
                className="sm:col-span-2"
              />
              <FieldRow
                label="Institute / School"
                value={student?.Department?.Institute?.InstituteName}
              />
              <FieldRow
                label="Department"
                value={student?.Department?.DepartmentName || "Unassigned"}
              />
              <FieldRow
                label="Enrollment No."
                value={student?.EnrollmentNo}
                mono
              />
              <FieldRow
                label="Current Semester"
                value={
                  student?.CurrentSem != null
                    ? `Semester ${student.CurrentSem}`
                    : null
                }
              />
            </CardContent>
          </Card>

          {/* Bio / Description */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="size-4 text-primary" />
                Bio / Description
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {student?.Description?.trim() || "No description provided."}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="min-w-0 space-y-6">
          {/* Assigned Mentor Card */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserCheck className="size-4 text-primary" />
                Assigned Mentor
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              {activeAssignment ? (
                <>
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ProfileAvatar
                      name={activeAssignment.Mentor.User.Name}
                      src={mentorPhotoUrl}
                      className="size-12 rounded-xl bg-primary/10 text-primary font-bold shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground truncate">
                        {activeAssignment.Mentor.User.Name}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {activeAssignment.Mentor.Department?.DepartmentName ||
                          "Faculty Mentor"}
                      </p>
                      {activeAssignment.Mentor.Education && (
                        <p className="text-xs text-muted-foreground truncate">
                          {activeAssignment.Mentor.Education}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5 text-sm border-t border-border pt-4">
                    <div className="flex items-start gap-2.5 text-muted-foreground min-w-0">
                      <Mail className="size-4 shrink-0 mt-0.5 text-muted-foreground/80" />
                      <span className="text-foreground break-words [overflow-wrap:anywhere] min-w-0">
                        {activeAssignment.Mentor.User.Email}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-muted-foreground">
                      <Phone className="size-4 shrink-0 text-muted-foreground/80" />
                      <span className="text-foreground">
                        {activeAssignment.Mentor.User.MobileNo || "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-muted-foreground">
                      <Building2 className="size-4 shrink-0 text-muted-foreground/80" />
                      <span className="text-foreground text-xs">
                        Assigned since{" "}
                        {formatShortDate(activeAssignment.FromDate)}
                      </span>
                    </div>
                  </div>

                  {activeAssignment.Mentor.Description?.trim() && (
                    <p className="text-xs text-muted-foreground leading-relaxed border-t border-border pt-3 whitespace-pre-wrap break-words">
                      {activeAssignment.Mentor.Description}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No mentor is currently assigned. Please contact your College
                  Admin if needed.
                </p>
              )}

              {/* Mentoring Summary Stats */}
              <div className="grid grid-cols-2 gap-3 border-t border-border pt-4">
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Sessions
                  </p>
                  <p className="mt-1 text-xl font-bold text-foreground">
                    {totalSessions}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Attended
                  </p>
                  <p className="mt-1 text-xl font-bold text-foreground flex items-center gap-1.5">
                    <CheckCircle2 className="size-4 text-emerald-600" />
                    {attendedSessions}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 col-span-2 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <CalendarDays className="size-3.5" />
                    Last Session
                  </span>
                  <span className="font-semibold text-foreground">
                    {formatShortDate(lastSessionDate)}
                  </span>
                </div>
                {nextMeetingDate && (
                  <div className="rounded-xl border border-border/60 bg-muted/30 p-3 col-span-2 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <CalendarDays className="size-3.5 text-primary" />
                      Next Meeting
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatShortDate(nextMeetingDate)}
                    </span>
                  </div>
                )}
              </div>

              <Link href="/student/mentoringhistory" className="block">
                <Button
                  variant="outline"
                  className="w-full justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2">
                    <History className="size-4" />
                    Mentoring History
                  </span>
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Account & Security Card */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-primary" />
                Account & Security
              </CardTitle>
              <CardDescription>
                Manage your sign-in password. All other profile updates are
                handled by your College Admin.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  Sign-In Methods
                </p>
                <div className="flex flex-wrap gap-2">
                  {hasPassword && (
                    <Badge variant="secondary" className="gap-1">
                      <Lock className="size-3" />
                      Password
                    </Badge>
                  )}
                  {hasGoogle && (
                    <Badge variant="outline" className="gap-1">
                      Google
                    </Badge>
                  )}
                  {!hasPassword && !hasGoogle && (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </div>
              </div>

              <Link href="/student/change-password" className="block">
                <Button className="w-full gap-2">
                  <KeyRound className="size-4" />
                  {hasPassword ? "Change Password" : "Set Password"}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
