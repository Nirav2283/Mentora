import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Brain,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Edit,
  GraduationCap,
  HeartPulse,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  UserCheck,
  Users,
} from "lucide-react";
import { EmptyState } from "@/app/components/EmptyState";
import {
  PrintStudentDossierControls,
  type PrintableSession,
} from "@/app/components/PrintStudentDossier";
import { NotifyParentWhatsAppButton } from "@/app/components/NotifyParentWhatsApp";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { Button } from "@/app/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/app/components/ui/table";

export interface StudentDetailSession {
  id: number;
  sid: string;
  dateOfMentoring: Date | null;
  nextMentoringDate: Date | null;
  agenda: string | null;
  issuesDiscussed: string | null;
  description: string | null;
  absentRemarks: string | null;
  attendanceStatus: "PRESENT" | "ABSENT" | null;
  learnerType: string | null;
  stressLevel: "LOW" | "MEDIUM" | "HIGH" | null;
  isParentPresent: boolean | null;
  parentName: string | null;
  parentsOpinion: string | null;
  staffOpinion: string | null;
  studentsOpinion: string | null;
  mentorName: string | null;
}

export interface StudentDetailMentorInfo {
  sid: string;
  name: string;
  departmentName: string | null;
  education: string | null;
  feedback: number | null;
  photoUrl: string | null;
  fromDate: Date | null;
  toDate: Date | null;
  isActivePairing: boolean;
}

export interface StudentDetailViewProps {
  role: "ADMIN" | "MENTOR";
  collegeName: string;
  collegeLogoUrl: string | null;
  attendanceThresholdPct: number;
  student: {
    sid: string;
    name: string;
    email: string;
    mobileNo: string | null;
    parentMobileNo: string | null;
    enrollmentNo: string;
    currentSem: number | null;
    departmentName: string;
    instituteCode: string | null;
    instituteName: string | null;
    degreeName: string | null;
    description: string | null;
    isActive: boolean;
    accountStatus: string | null;
    photoUrl: string | null;
    createdAt: Date | null;
  };
  mentor: StudentDetailMentorInfo | null;
  sessions: StudentDetailSession[];
  canPrintRecords: boolean;
  canEmail: boolean;
  canUseWhatsappAi: boolean;
}

function formatDate(date: Date | null | undefined): string {
  if (!date) return "TBA";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function formatLabel(value: string | null | undefined): string {
  if (!value) return "N/A";
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function InfoField({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: string | number | null | undefined;
  wide?: boolean;
}) {
  const display =
    value === null || value === undefined || String(value).trim() === ""
      ? "—"
      : String(value);

  return (
    <div className={`min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-sm font-medium text-foreground break-words [overflow-wrap:anywhere]">
        {display}
      </p>
    </div>
  );
}

export function StudentDetailView({
  role,
  collegeName,
  collegeLogoUrl,
  attendanceThresholdPct,
  student,
  mentor,
  sessions,
  canPrintRecords,
  canEmail,
  canUseWhatsappAi,
}: StudentDetailViewProps) {
  const conductedSessions = sessions.filter((s) => s.attendanceStatus !== null);
  const totalConducted = conductedSessions.length;
  const presentCount = conductedSessions.filter(
    (s) => s.attendanceStatus === "PRESENT"
  ).length;
  const attendancePct =
    totalConducted > 0 ? Math.round((presentCount / totalConducted) * 100) : null;

  const parentMeetingsCount = sessions.filter((s) => s.isParentPresent).length;
  const highStressCount = sessions.filter((s) => s.stressLevel === "HIGH").length;

  let consecutiveAbsences = 0;
  for (const s of conductedSessions) {
    if (s.attendanceStatus === "ABSENT") {
      consecutiveAbsences += 1;
    } else {
      break;
    }
  }

  const latestSession = sessions[0] ?? null;
  const latestStress = latestSession?.stressLevel ?? null;
  const latestLearner = latestSession?.learnerType ?? null;

  const isLowAttendance =
    attendancePct !== null && attendancePct < attendanceThresholdPct;
  const isHighStress = latestStress === "HIGH";
  const isConsecutiveAbsent = consecutiveAbsences >= 2;
  const isAtRisk = isLowAttendance || isHighStress || isConsecutiveAbsent;

  const upcomingDates = sessions
    .map((s) => s.nextMentoringDate)
    .filter((d): d is Date => Boolean(d && d >= new Date(new Date().setHours(0, 0, 0, 0))))
    .sort((a, b) => a.getTime() - b.getTime());
  const nextFollowUp = upcomingDates[0] ?? null;

  const stressMeta =
    latestStress === "HIGH"
      ? {
          label: "High",
          badgeVariant: "destructive" as const,
          barClass: "bg-destructive w-[90%]",
          hint: "Follow-up support recommended",
        }
      : latestStress === "MEDIUM"
        ? {
            label: "Medium",
            badgeVariant: "warning" as const,
            barClass: "bg-amber-500 w-[60%]",
            hint: "Moderate load observed",
          }
        : latestStress === "LOW"
          ? {
              label: "Low",
              badgeVariant: "success" as const,
              barClass: "bg-emerald-500 w-[28%]",
              hint: "Relaxed and balanced",
            }
          : {
              label: "Not Recorded",
              badgeVariant: "outline" as const,
              barClass: "bg-muted-foreground/20 w-0",
              hint: "No stress assessment recorded yet",
            };

  const printableSessions: PrintableSession[] = sessions.map((s) => ({
    StudentMentoringSID: s.sid,
    DateOfMentoring: s.dateOfMentoring ? new Date(s.dateOfMentoring).toISOString() : null,
    NextMentoringDate: s.nextMentoringDate
      ? new Date(s.nextMentoringDate).toISOString()
      : null,
    MentoringMeetingAgenda: s.agenda,
    IssuesDiscussed: s.issuesDiscussed,
    AttendanceStatus: s.attendanceStatus,
    IsParentPresent: s.isParentPresent,
    StressLevel: s.stressLevel,
    StaffOpinion: s.staffOpinion,
  }));

  const backHref = role === "ADMIN" ? "/admin/students" : "/mentor/students";
  const backLabel = role === "ADMIN" ? "Back to Students" : "Back to Assigned Students";

  const emailHref =
    role === "ADMIN"
      ? `/admin/emails?audience=STUDENTS&studentSid=${encodeURIComponent(student.sid)}`
      : `/mentor/announcements`;

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
      {/* Top Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link href={backHref} className="print:hidden">
          <Button
            variant="ghost"
            size="sm"
            className="gap-2 text-muted-foreground hover:text-foreground -ml-2"
          >
            <ArrowLeft className="size-4" />
            {backLabel}
          </Button>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {role === "ADMIN" && (
            <Link href={`/admin/students/${student.sid}/edit`} className="print:hidden">
              <Button variant="outline" size="sm" className="gap-1.5">
                <Edit className="size-4" />
                Edit Student
              </Button>
            </Link>
          )}
          {role === "MENTOR" && (
            <Link href="/mentor/sessions" className="print:hidden">
              <Button size="sm" className="gap-1.5">
                <Plus className="size-4" />
                Record Session
              </Button>
            </Link>
          )}
          {canEmail && (
            <Link href={emailHref} className="print:hidden">
              <Button variant="outline" size="sm" className="gap-1.5">
                <Mail className="size-4" />
                {role === "ADMIN" ? "Email Student" : "Announcements"}
              </Button>
            </Link>
          )}
          {canPrintRecords && (
            <PrintStudentDossierControls
              collegeName={collegeName}
              collegeLogoUrl={collegeLogoUrl}
              student={{
                StudentName: student.name,
                EnrollmentNo: student.enrollmentNo,
                DepartmentName: student.departmentName,
                CurrentSem: student.currentSem,
                MobileNo: student.mobileNo,
                EmailAddress: student.email,
                MentorName: mentor?.name ?? null,
              }}
              attendancePercentage={attendancePct ?? 0}
              sessions={printableSessions}
            />
          )}
        </div>
      </div>

      {/* Print-only Dossier renders from PrintStudentDossierControls above */}
      <div className="print:hidden space-y-6">
        {/* Main Profile + Insights Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Student Profile Card */}
          <Card className="lg:col-span-2 min-w-0">
            <CardContent className="p-6 md:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <ProfileAvatar
                  name={student.name}
                  src={student.photoUrl}
                  size="xl"
                  className="size-24 rounded-2xl bg-primary text-primary-foreground text-3xl shrink-0"
                />
                <div className="min-w-0 space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground break-words">
                      {student.name}
                    </h1>
                    <Badge variant={student.isActive ? "success" : "warning"}>
                      {student.isActive ? "Active" : "Inactive"}
                    </Badge>
                    {role === "ADMIN" && student.accountStatus && (
                      <Badge
                        variant={
                          student.accountStatus === "ACTIVE"
                            ? "secondary"
                            : student.accountStatus === "SUSPENDED"
                              ? "destructive"
                              : "outline"
                        }
                      >
                        {student.accountStatus}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <GraduationCap className="size-4 text-primary shrink-0" />
                      {student.departmentName}
                      {student.currentSem ? ` · Sem ${student.currentSem}` : ""}
                    </span>
                    {student.instituteCode && (
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="size-4 text-primary shrink-0" />
                        {student.instituteCode}
                        {student.degreeName ? ` (${student.degreeName})` : ""}
                      </span>
                    )}
                  </div>

                  {/* Live At-Risk Alert Badges */}
                  {isAtRisk && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {isHighStress && (
                        <Badge variant="destructive" className="gap-1">
                          <HeartPulse className="size-3" />
                          High Stress
                        </Badge>
                      )}
                      {isConsecutiveAbsent && (
                        <Badge variant="warning" className="gap-1">
                          <AlertTriangle className="size-3" />
                          {consecutiveAbsences} Consecutive Absent
                        </Badge>
                      )}
                      {isLowAttendance && (
                        <Badge variant="secondary" className="gap-1">
                          <AlertCircle className="size-3" />
                          Below {attendanceThresholdPct}% Attendance
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Contact & Academic Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 py-6 border-y border-border">
                <InfoField label="Enrollment No" value={student.enrollmentNo} />
                <InfoField label="Mobile Number" value={student.mobileNo} />
                <InfoField label="Parent Mobile" value={student.parentMobileNo} />
                <InfoField
                  label="Current Semester"
                  value={student.currentSem ? `Semester ${student.currentSem}` : null}
                />
                <InfoField label="Department" value={student.departmentName} />
                <InfoField label="Learner Type" value={formatLabel(latestLearner)} />
                <InfoField label="Email Address" value={student.email} wide />
                <InfoField
                  label="Enrolled On"
                  value={student.createdAt ? formatDate(student.createdAt) : null}
                />
              </div>

              {/* Bio / Description */}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Notes / Description
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  {student.description?.trim() || "No description provided."}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Right Column: Mentor + Behavioral Insights */}
          <div className="space-y-6 min-w-0">
            {/* Assigned Mentor Card */}
            <Card>
              <CardHeader className="border-b border-border py-4">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                    <Users className="size-4 text-primary" />
                    {mentor?.isActivePairing ? "Assigned Mentor" : "Previous Mentor"}
                  </CardTitle>
                  {mentor && !mentor.isActivePairing && (
                    <Badge variant="outline" className="text-[10px]">
                      Ended
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-5">
                {mentor ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <ProfileAvatar
                        name={mentor.name}
                        src={mentor.photoUrl}
                        className="size-11"
                      />
                      <div className="min-w-0 flex-1">
                        {role === "ADMIN" ? (
                          <Link
                            href={`/admin/mentors/${mentor.sid}`}
                            className="text-sm font-bold text-foreground hover:underline truncate block"
                          >
                            {mentor.name}
                          </Link>
                        ) : (
                          <p className="text-sm font-bold text-foreground truncate">
                            {mentor.name}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground truncate">
                          {mentor.departmentName || "Faculty Mentor"}
                        </p>
                      </div>
                    </div>
                    {(mentor.fromDate || mentor.toDate) && (
                      <div className="text-xs text-muted-foreground pt-2 border-t border-border flex items-center justify-between gap-2">
                        <span>Pairing period</span>
                        <span className="font-medium text-foreground">
                          {formatDate(mentor.fromDate)}
                          {mentor.toDate ? ` → ${formatDate(mentor.toDate)}` : " → Ongoing"}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      No mentor assigned yet.
                    </p>
                    {role === "ADMIN" && (
                      <Link href="/admin/mentors/assignmentor" className="block">
                        <Button variant="outline" size="sm" className="w-full">
                          Assign Mentor
                        </Button>
                      </Link>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Behavioral Insights */}
            <Card>
              <CardHeader className="border-b border-border py-4">
                <CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Brain className="size-4 text-primary" />
                  Behavioral Insights
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-foreground">
                      Latest Stress Level
                    </span>
                    <Badge variant={stressMeta.badgeVariant}>
                      {stressMeta.label}
                    </Badge>
                  </div>
                  <div className="w-full bg-muted h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${stressMeta.barClass}`}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    {stressMeta.hint}
                  </p>
                </div>

                {nextFollowUp && (
                  <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CalendarClock className="size-4 text-primary shrink-0" />
                      <span>Next Follow-up</span>
                    </div>
                    <span className="text-xs font-bold text-foreground">
                      {formatDate(nextFollowUp)}
                    </span>
                  </div>
                )}

                <div className="p-4 bg-muted/50 rounded-xl border-l-4 border-primary">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                    Latest Staff Opinion
                  </p>
                  <p className="text-xs italic text-foreground/90 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {latestSession?.staffOpinion
                      ? `"${latestSession.staffOpinion}"`
                      : "No remarks recorded yet."}
                  </p>
                  {latestSession?.mentorName && (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      — {latestSession.mentorName}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-5 text-center space-y-1">
              <p className="text-3xl font-bold text-foreground">
                {sessions.length}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Total Sessions
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 text-center space-y-1">
              <p
                className={`text-3xl font-bold ${
                  attendancePct === null
                    ? "text-muted-foreground"
                    : isLowAttendance
                      ? "text-destructive"
                      : "text-foreground"
                }`}
              >
                {attendancePct !== null ? `${attendancePct}%` : "—"}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Attendance ({presentCount}/{totalConducted})
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 text-center space-y-1">
              <p className="text-3xl font-bold text-foreground">
                {parentMeetingsCount}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Parent Meetings
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 text-center space-y-1">
              <div className="flex items-center justify-center gap-1.5">
                {totalConducted === 0 ? (
                  <p className="text-xl font-bold text-muted-foreground">
                    No Sessions
                  </p>
                ) : isAtRisk ? (
                  <>
                    <AlertCircle className="size-5 text-destructive" />
                    <p className="text-xl font-bold text-destructive">
                      Action Req.
                    </p>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-5 text-emerald-600" />
                    <p className="text-xl font-bold text-emerald-600">
                      On Track
                    </p>
                  </>
                )}
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {highStressCount > 0
                  ? `${highStressCount} High-Stress Logged`
                  : `Target ≥ ${attendanceThresholdPct}%`}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Mentoring Session History Table */}
        <Card>
          <CardHeader className="border-b border-border flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Mentoring Session History</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Complete timeline across all mentoring pairings
              </p>
            </div>
            <Badge variant="secondary">{sessions.length} total</Badge>
          </CardHeader>

          {sessions.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="size-6" />}
              title="No mentoring sessions recorded"
              description={
                role === "MENTOR"
                  ? "Use 'Record Session' above to log your first mentoring session with this student."
                  : "Once a mentor logs a session with this student, the full session history will appear here."
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Date</TableHead>
                  <TableHead>Agenda &amp; Discussion</TableHead>
                  <TableHead>Stress</TableHead>
                  <TableHead>Parent</TableHead>
                  <TableHead>Attendance</TableHead>
                  <TableHead>Feedback</TableHead>
                  {role === "MENTOR" && canUseWhatsappAi && (
                    <TableHead className="text-right">Parent Update</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="whitespace-nowrap align-top">
                      <div className="font-semibold text-foreground text-sm">
                        {formatDate(s.dateOfMentoring)}
                      </div>
                      {s.mentorName && (
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {s.mentorName}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="max-w-md whitespace-normal align-top">
                      <div className="font-semibold text-foreground text-sm">
                        {s.agenda || "—"}
                      </div>
                      {s.issuesDiscussed && (
                        <p className="text-xs text-muted-foreground leading-relaxed mt-1 whitespace-pre-wrap break-words">
                          {s.issuesDiscussed}
                        </p>
                      )}
                      {s.absentRemarks && s.attendanceStatus === "ABSENT" && (
                        <p className="text-xs text-destructive mt-1">
                          Absent remark: {s.absentRemarks}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      {s.stressLevel ? (
                        <Badge
                          variant={
                            s.stressLevel === "HIGH"
                              ? "destructive"
                              : s.stressLevel === "MEDIUM"
                                ? "warning"
                                : "success"
                          }
                        >
                          {formatLabel(s.stressLevel)}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      {s.isParentPresent ? (
                        <div className="flex items-center gap-1 text-xs font-semibold text-emerald-600">
                          <UserCheck className="size-3.5" />
                          <span>{s.parentName || "Yes"}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">No</span>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      {s.attendanceStatus === "PRESENT" ? (
                        <Badge variant="success">Present</Badge>
                      ) : s.attendanceStatus === "ABSENT" ? (
                        <Badge variant="destructive">Absent</Badge>
                      ) : (
                        <Badge variant="warning">Pending</Badge>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      {s.studentsOpinion ? (
                        <span
                          className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium"
                          title={s.studentsOpinion}
                        >
                          <MessageSquare className="size-3.5" />
                          Given
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    {role === "MENTOR" && canUseWhatsappAi && (
                      <TableCell className="text-right whitespace-nowrap align-top">
                        <NotifyParentWhatsAppButton
                          compact
                          parentMobileNo={student.parentMobileNo}
                          studentName={student.name}
                          mentorName={s.mentorName ?? mentor?.name ?? undefined}
                          collegeName={collegeName}
                          dateOfMentoring={
                            s.dateOfMentoring
                              ? new Date(s.dateOfMentoring).toISOString()
                              : null
                          }
                          nextMentoringDate={
                            s.nextMentoringDate
                              ? new Date(s.nextMentoringDate).toISOString()
                              : null
                          }
                          attendanceStatus={s.attendanceStatus}
                          stressLevel={s.stressLevel}
                          agenda={s.agenda}
                          issuesDiscussed={s.issuesDiscussed}
                          description={s.description}
                          absentRemarks={s.absentRemarks}
                        />
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
