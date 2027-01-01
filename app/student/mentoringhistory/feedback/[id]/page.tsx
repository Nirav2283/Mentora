import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import {
  AttendanceStatusCodeById,
  SchemaCodes,
  isValidSID,
} from "@/app/lib/schemaCodes";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  FileText,
  GraduationCap,
  MessageSquare,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { Button } from "@/app/components/ui/button";
import FeedbackFormClient from "./FeedbackFormClient";

export const dynamic = "force-dynamic";

export default async function SessionFeedbackPage({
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
      <div className="py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <AlertCircle className="size-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-foreground">Invalid Session Link</h2>
              <p className="text-sm text-muted-foreground">
                This feedback link appears invalid or incomplete.
              </p>
            </div>
            <Link href="/student/mentoringhistory" className="inline-block">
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

  const [entitlements, session] = await Promise.all([
    getCollegeEntitlements(user.CollegeID),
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
            Mentor: {
              select: {
                Department: { select: { DepartmentName: true } },
                User: { select: { Name: true, ProfileImagePath: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  if (!session) {
    return (
      <div className="py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <AlertCircle className="size-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-foreground">Session Not Found</h2>
              <p className="text-sm text-muted-foreground">
                This mentoring session does not exist or you do not have access to it.
              </p>
            </div>
            <Link href="/student/mentoringhistory" className="inline-block">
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

  const mentorName = session.StudentMentor.Mentor.User.Name;
  const mentorDepartment =
    session.StudentMentor.Mentor.Department?.DepartmentName || "Faculty Mentor";
  const mentorPhotoUrl = await createSignedProfileImageUrl(
    session.StudentMentor.Mentor.User?.ProfileImagePath
  );
  const attendanceStatus =
    session.AttendanceStatusID != null
      ? AttendanceStatusCodeById[session.AttendanceStatusID] ?? null
      : null;

  const dateStr = session.DateOfMentoring
    ? new Date(session.DateOfMentoring).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "TBA";
  const agenda = session.MentoringMeetingAgenda || "Mentoring Session";
  const alreadySubmitted = Boolean(
    session.StudentsOpinion && session.StudentsOpinion.trim() !== ""
  );
  const canSubmit = attendanceStatus === "PRESENT" && !alreadySubmitted;

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      {/* Breadcrumb & Heading */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-medium">
          <Link
            href="/student/mentoringhistory"
            className="hover:text-foreground transition-colors"
          >
            Mentoring History
          </Link>
          <ChevronRight className="size-3.5" />
          <Link
            href={`/student/mentoringhistory/${sessionSid}`}
            className="hover:text-foreground transition-colors truncate max-w-[200px]"
          >
            {agenda}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="text-foreground font-semibold">Feedback</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-foreground text-2xl sm:text-3xl font-bold tracking-tight">
              Session Feedback
            </h1>
            <p className="text-muted-foreground text-sm">
              Share your experience from this mentoring session with {mentorName}.
            </p>
          </div>
          <Link href={`/student/mentoringhistory/${sessionSid}`}>
            <Button variant="outline" size="sm" className="gap-1.5 shrink-0">
              <ArrowLeft className="size-4" />
              Session Details
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Session Summary Sidebar */}
        <Card className="lg:col-span-4 lg:sticky lg:top-6 overflow-hidden">
          <CardHeader className="border-b border-border bg-muted/30 py-4">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Session Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-5">
            {/* Mentor */}
            <div className="flex items-center gap-3.5">
              <ProfileAvatar
                name={mentorName}
                src={mentorPhotoUrl}
                size="lg"
                className="size-12 rounded-xl bg-primary text-primary-foreground text-base font-bold shrink-0"
              />
              <div className="min-w-0">
                <p className="text-foreground font-bold text-sm truncate">
                  {mentorName}
                </p>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                  <GraduationCap className="size-3.5 shrink-0" />
                  <span className="truncate">{mentorDepartment}</span>
                </p>
              </div>
            </div>

            <div className="h-px bg-border" />

            {/* Meta rows */}
            <div className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <div className="size-8 rounded-lg bg-muted border border-border flex items-center justify-center text-muted-foreground shrink-0">
                  <Calendar className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
                    Session Date
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className="font-semibold text-foreground">{dateStr}</span>
                    {attendanceStatus === "PRESENT" ? (
                      <Badge variant="success" className="text-[10px] py-0 px-1.5">
                        Present
                      </Badge>
                    ) : attendanceStatus === "ABSENT" ? (
                      <Badge variant="destructive" className="text-[10px] py-0 px-1.5">
                        Absent
                      </Badge>
                    ) : (
                      <Badge variant="warning" className="text-[10px] py-0 px-1.5">
                        Pending
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="size-8 rounded-lg bg-muted border border-border flex items-center justify-center text-muted-foreground shrink-0">
                  <MessageSquare className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
                    Agenda
                  </p>
                  <p className="font-semibold text-foreground leading-snug mt-0.5">
                    {agenda}
                  </p>
                </div>
              </div>

              {session.IssuesDiscussed && (
                <div className="flex items-start gap-3">
                  <div className="size-8 rounded-lg bg-muted border border-border flex items-center justify-center text-muted-foreground shrink-0">
                    <FileText className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
                      Topics Discussed
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 line-clamp-4">
                      {session.IssuesDiscussed}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Right: Feedback Form or Read-only State */}
        <div className="lg:col-span-8">
          {alreadySubmitted ? (
            <Card>
              <CardContent className="p-8 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="size-11 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="size-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-foreground">
                      Feedback Already Submitted
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Thank you for sharing your thoughts on this session.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-muted/40 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Your Submitted Comments
                  </p>
                  <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                    {session.StudentsOpinion}
                  </p>
                </div>

                <div className="flex justify-end">
                  <Link href={`/student/mentoringhistory/${sessionSid}`}>
                    <Button variant="outline" className="gap-2">
                      <ArrowLeft className="size-4" />
                      Back to Session Details
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : !canSubmit ? (
            <Card>
              <CardContent className="p-8 text-center space-y-4">
                <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <AlertCircle className="size-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-foreground">
                    Feedback Not Available Yet
                  </h2>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Session feedback can only be submitted after your attendance is marked Present.
                  </p>
                </div>
                <Link href={`/student/mentoringhistory/${sessionSid}`} className="inline-block">
                  <Button variant="outline" className="gap-2">
                    <ArrowLeft className="size-4" />
                    Back to Session Details
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <FeedbackFormClient
              sessionSid={sessionSid}
              canMakeConstructive={entitlements.features.aiFeedbackPolish}
            />
          )}
        </div>
      </div>
    </div>
  );
}
