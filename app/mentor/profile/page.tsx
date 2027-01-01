import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  FileText,
  GraduationCap,
  KeyRound,
  Lock,
  MessageSquare,
  ShieldCheck,
  Star,
  User,
  Users,
} from "lucide-react";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { ActivityStatusIds } from "@/app/lib/schemaCodes";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
  Card,
  CardContent,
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
    timeZone: "Asia/Kolkata",
  });
}

function FieldRow({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string | number | null | undefined;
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
      <p className="mt-1 text-sm font-semibold text-foreground break-words [overflow-wrap:anywhere]">
        {display}
      </p>
    </div>
  );
}

export default async function MentorProfilePage() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.Role !== "MENTOR") {
    redirect("/login");
  }

  const now = new Date();

  const [mentor, profilePhotoUrl, passwordRow, googleRow] = await Promise.all([
    prisma.mentors.findFirst({
      where: {
        UserID: sessionUser.UserID,
        CollegeID: sessionUser.CollegeID,
      },
      select: {
        MentorID: true,
        Education: true,
        Feedback: true,
        Description: true,
        CreatedAt: true,
        College: {
          select: {
            CollegeName: true,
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

  const [activeMenteesCount, totalSessionsCount, upcomingSessions] = mentor
    ? await Promise.all([
        prisma.studentMentors.count({
          where: {
            MentorID: mentor.MentorID,
            CollegeID: sessionUser.CollegeID,
            Student: { ActivityStatusID: ActivityStatusIds.ACTIVE },
            OR: [{ ToDate: null }, { ToDate: { gt: now } }],
          },
        }),
        prisma.mentoringSessions.count({
          where: {
            StudentMentor: {
              MentorID: mentor.MentorID,
              CollegeID: sessionUser.CollegeID,
            },
          },
        }),
        prisma.mentoringSessions.findMany({
          where: {
            StudentMentor: {
              MentorID: mentor.MentorID,
              CollegeID: sessionUser.CollegeID,
              OR: [{ ToDate: null }, { ToDate: { gt: now } }],
            },
            OR: [
              { NextMentoringDate: { gte: now } },
              {
                DateOfMentoring: null,
                ScheduledMeetingDate: { gte: now },
              },
            ],
          },
          select: {
            NextMentoringDate: true,
            ScheduledMeetingDate: true,
          },
          take: 50,
        }),
      ])
    : [0, 0, []];

  const upcomingDates = upcomingSessions
    .flatMap((s) => [s.NextMentoringDate, s.ScheduledMeetingDate])
    .filter((d): d is Date => Boolean(d && d >= now))
    .sort((a, b) => a.getTime() - b.getTime());
  const nextMeetingDate = upcomingDates[0] ?? null;

  const hasPassword = Boolean(passwordRow);
  const hasGoogle = Boolean(googleRow);
  const collegeName =
    mentor?.College?.CollegeName || sessionUser.college.CollegeName || "—";

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-12 animate-fade-in">
      {/* Header / Profile Summary Card */}
      <Card className="rounded-2xl border-border shadow-sm">
        <CardContent className="p-6 md:p-8">
          <div className="flex flex-col sm:flex-row items-center gap-6">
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
                <Badge variant="success">Active</Badge>
                <Badge variant="outline" className="font-medium">
                  Faculty Mentor
                </Badge>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
                {mentor?.Department?.DepartmentName && (
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap className="size-4 text-primary shrink-0" />
                    <span>{mentor.Department.DepartmentName}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="size-4 text-primary shrink-0" />
                  <span>{collegeName}</span>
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
          {/* Contact Details */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="size-4 text-primary" />
                Personal & Contact Details
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <FieldRow label="Full Name" value={sessionUser.Name} />
              <FieldRow label="Mobile Number" value={sessionUser.MobileNo} />
              <FieldRow
                label="Email Address"
                value={sessionUser.Email}
                className="sm:col-span-2"
              />
              <FieldRow label="Role" value="Faculty Mentor" />
              <FieldRow
                label="Joined Mentora"
                value={formatShortDate(mentor?.CreatedAt)}
              />
            </CardContent>
          </Card>

          {/* Professional / Academic Info */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <GraduationCap className="size-4 text-primary" />
                Professional & Department Info
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <FieldRow
                label="College / Institution"
                value={collegeName}
                className="sm:col-span-2"
              />
              <FieldRow
                label="Institute / School"
                value={mentor?.Department?.Institute?.InstituteName}
              />
              <FieldRow
                label="Primary Department"
                value={mentor?.Department?.DepartmentName || "Unassigned"}
              />
              <FieldRow
                label="Education / Qualification"
                value={mentor?.Education}
                className="sm:col-span-2"
              />
            </CardContent>
          </Card>

          {/* Bio / Description */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="size-4 text-primary" />
                Bio / About Me
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {mentor?.Description?.trim() || "No bio provided."}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="min-w-0 space-y-6">
          {/* Mentoring Overview Card */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4 text-primary" />
                Mentoring Overview
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Active Mentees
                  </p>
                  <p className="mt-1 text-xl font-bold text-foreground">
                    {activeMenteesCount}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Sessions Logged
                  </p>
                  <p className="mt-1 text-xl font-bold text-foreground">
                    {totalSessionsCount}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 col-span-2 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <Star className="size-3.5 text-amber-500" />
                    Student Feedback Score
                  </span>
                  <span className="font-semibold text-foreground">
                    {mentor?.Feedback != null ? `${mentor.Feedback} / 5` : "—"}
                  </span>
                </div>
                {nextMeetingDate && (
                  <div className="rounded-xl border border-border/60 bg-muted/30 p-3 col-span-2 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <CalendarDays className="size-3.5 text-primary" />
                      Next Scheduled
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatShortDate(nextMeetingDate)}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-1">
                <Link href="/mentor/students" className="block">
                  <Button
                    variant="outline"
                    className="w-full justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Users className="size-4" />
                      Assigned Students
                    </span>
                    <ArrowRight className="size-4" />
                  </Button>
                </Link>
                <Link href="/mentor/sessions" className="block">
                  <Button
                    variant="outline"
                    className="w-full justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MessageSquare className="size-4" />
                      Sessions
                    </span>
                    <ArrowRight className="size-4" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Account & Security Card */}
          <Card className="rounded-2xl border-border shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-primary" />
                Account & Security
              </CardTitle>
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

              <Link href="/mentor/change-password" className="block">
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
