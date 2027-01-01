import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { prisma } from "@/app/lib/prisma";
import { redirect } from "next/navigation";
import Link from "next/link";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import {
  GraduationCap,
  Users,
  MessageSquare,
  AlertTriangle,
  UserX,
  Clock,
  ArrowRight,
} from "lucide-react";
import SendRemindersCard from "@/app/components/SendRemindersCard";
import WeeklyMentoringChart, {
  type WeeklyDayPoint,
} from "@/app/components/WeeklyMentoringChart";
import CurrentMentorStatusCard from "@/app/components/CurrentMentorStatusCard";
import { createSignedProfileImageUrls } from "@/app/lib/supabaseStorage";
import {
  ActivityStatusIds,
  AttendanceStatusIds,
  StressLevelIds,
} from "@/app/lib/schemaCodes";

const StatCard = ({
  icon: Icon,
  label,
  value,
  badgeText,
  badgeVariant = "secondary",
  subtext,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  badgeText?: string;
  badgeVariant?: "secondary" | "destructive" | "warning" | "success" | "outline";
  subtext: string;
  href?: string;
}) => {
  const inner = (
    <Card className="hover:shadow-md transition-all h-full">
      <CardContent className="p-6">
        <div className="flex justify-between items-start mb-4">
          <div className="p-3 rounded-xl bg-muted">
            <Icon className="size-6 text-foreground" />
          </div>
          {badgeText ? <Badge variant={badgeVariant}>{badgeText}</Badge> : null}
        </div>
        <h3 className="text-muted-foreground text-sm font-semibold uppercase tracking-wider">
          {label}
        </h3>
        <div className="flex items-baseline gap-2 mt-1">
          <p className="text-3xl font-bold text-foreground">{value}</p>
          <span className="text-xs text-muted-foreground font-medium">
            {subtext}
          </span>
        </div>
      </CardContent>
    </Card>
  );

  return href ? (
    <Link href={href} className="block h-full">
      {inner}
    </Link>
  ) : (
    inner
  );
};

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user || user.Role !== "ADMIN") redirect("/login");

  const CollegeID = user.CollegeID;

  const now = new Date();
  const windowStart = new Date(now);
  windowStart.setHours(0, 0, 0, 0);

  const twoDaysEnd = new Date(windowStart);
  twoDaysEnd.setDate(twoDaysEnd.getDate() + 2);
  twoDaysEnd.setHours(23, 59, 59, 999);

  const sevenDaysEnd = new Date(windowStart);
  sevenDaysEnd.setDate(sevenDaysEnd.getDate() + 7);
  sevenDaysEnd.setHours(23, 59, 59, 999);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    entitlements,
    collegeSettings,
    studentCount,
    mentors,
    sessionsByDeptRaw,
    studentsWithSessions,
    activeStudentSessions,
    upcomingCountTwoDays,
    upcomingCountSevenDays,
  ] = await Promise.all([
    getCollegeEntitlements(CollegeID),
    prisma.collegeSettings
      .findUnique({
        where: { CollegeID },
        select: {
          ReminderLeadDays: true,
          EmailRemindersEnabled: true,
          AttendanceThresholdPct: true,
        },
      })
      .catch(() => null),
    prisma.students.count({
      where: { CollegeID, ActivityStatusID: ActivityStatusIds.ACTIVE },
    }),
    prisma.mentors.findMany({
      where: { CollegeID },
      select: {
        MentorID: true,
        MentorSID: true,
        User: { select: { Name: true, ProfileImagePath: true } },
        Department: { select: { DepartmentName: true } },
        StudentMentors: {
          where: {
            CollegeID,
            OR: [{ ToDate: null }, { ToDate: { gt: now } }],
            Student: { ActivityStatusID: ActivityStatusIds.ACTIVE },
          },
          select: {
            StudentID: true,
            MentoringSessions: {
              orderBy: [{ DateOfMentoring: "desc" }, { CreatedAt: "desc" }],
              take: 1,
              select: {
                AttendanceStatusID: true,
                NextMentoringDate: true,
              },
            },
          },
        },
      },
    }),
    prisma.mentoringSessions.findMany({
      where: { StudentMentor: { CollegeID } },
      select: {
        DateOfMentoring: true,
        StudentMentor: {
          select: {
            StudentID: true,
            MentorID: true,
            Mentor: {
              select: { Department: { select: { DepartmentName: true } } },
            },
          },
        },
      },
    }),
    prisma.students.count({
      where: {
        CollegeID,
        ActivityStatusID: ActivityStatusIds.ACTIVE,
        StudentMentors: { some: { MentoringSessions: { some: {} } } },
      },
    }),
    prisma.students.findMany({
      where: { CollegeID, ActivityStatusID: ActivityStatusIds.ACTIVE },
      select: {
        StudentID: true,
        StudentMentors: {
          select: {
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
    prisma.mentoringSessions.count({
      where: {
        StudentMentor: {
          CollegeID,
          Student: { ActivityStatusID: ActivityStatusIds.ACTIVE },
          OR: [{ ToDate: null }, { ToDate: { gt: now } }],
        },
        OR: [
          {
            DateOfMentoring: null,
            AttendanceStatusID: null,
            ScheduledMeetingDate: { gte: windowStart, lte: twoDaysEnd },
          },
          { NextMentoringDate: { gte: windowStart, lte: twoDaysEnd } },
        ],
      },
    }),
    prisma.mentoringSessions.count({
      where: {
        StudentMentor: {
          CollegeID,
          Student: { ActivityStatusID: ActivityStatusIds.ACTIVE },
          OR: [{ ToDate: null }, { ToDate: { gt: now } }],
        },
        OR: [
          {
            DateOfMentoring: null,
            AttendanceStatusID: null,
            ScheduledMeetingDate: { gte: windowStart, lte: sevenDaysEnd },
          },
          { NextMentoringDate: { gte: windowStart, lte: sevenDaysEnd } },
        ],
      },
    }),
  ]);

  const reminderLeadDays =
    typeof collegeSettings?.ReminderLeadDays === "number"
      ? collegeSettings.ReminderLeadDays
      : 2;
  const emailRemindersDisabled = collegeSettings?.EmailRemindersEnabled === 0;
  const thresholdPct =
    typeof collegeSettings?.AttendanceThresholdPct === "number" &&
    collegeSettings.AttendanceThresholdPct >= 1 &&
    collegeSettings.AttendanceThresholdPct <= 100
      ? collegeSettings.AttendanceThresholdPct
      : 75;

  const mentorCount = mentors.length;
  const sessions = sessionsByDeptRaw.length;

  const assignedStudentIds = new Set<number>();
  const deptCounts: Record<string, number> = {};
  const sessionsThisMonthByMentor: Record<number, number> = {};
  const dailyStudentSets: Record<string, Set<number>> = {};
  const dailySessionCounts: Record<string, number> = {};

  sessionsByDeptRaw.forEach((s) => {
    const dept = s.StudentMentor.Mentor?.Department?.DepartmentName || "General";
    deptCounts[dept] = (deptCounts[dept] || 0) + 1;
    if (s.DateOfMentoring) {
      const dateKey = s.DateOfMentoring.toISOString().slice(0, 10);
      if (!dailyStudentSets[dateKey]) dailyStudentSets[dateKey] = new Set();
      dailyStudentSets[dateKey].add(s.StudentMentor.StudentID);
      dailySessionCounts[dateKey] = (dailySessionCounts[dateKey] || 0) + 1;

      if (s.DateOfMentoring >= monthStart) {
        const mId = s.StudentMentor.MentorID;
        sessionsThisMonthByMentor[mId] = (sessionsThisMonthByMentor[mId] || 0) + 1;
      }
    }
  });

  // Compute At-Risk count using AttendanceThresholdPct
  let atRiskCount = 0;
  let belowThresholdCount = 0;
  for (const stu of activeStudentSessions) {
    const all = stu.StudentMentors.flatMap((sm) => sm.MentoringSessions);
    if (all.length === 0) continue;
    all.sort(
      (a, b) =>
        (b.DateOfMentoring ?? b.CreatedAt).getTime() -
        (a.DateOfMentoring ?? a.CreatedAt).getTime()
    );
    const conducted = all.filter((x) => x.AttendanceStatusID !== null);
    const presentCount = conducted.filter(
      (x) => x.AttendanceStatusID === AttendanceStatusIds.PRESENT
    ).length;
    const pct =
      conducted.length > 0 ? (presentCount / conducted.length) * 100 : null;
    let consecutiveAbsences = 0;
    for (const c of conducted) {
      if (c.AttendanceStatusID === AttendanceStatusIds.ABSENT) {
        consecutiveAbsences += 1;
      } else {
        break;
      }
    }
    const isHighStress = all[0]?.StressLevelID === StressLevelIds.HIGH;
    const isLowAtt = pct !== null && pct < thresholdPct;
    if (isLowAtt) belowThresholdCount += 1;
    if (isHighStress || consecutiveAbsences >= 2 || isLowAtt) {
      atRiskCount += 1;
    }
  }

  // Build Monday-Sunday buckets for the current week
  const dayOfWeek = now.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const weekStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + diffToMonday
  );
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const formatLocalKey = (d: Date) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const todayKey = formatLocalKey(now);

  const weeklyData: WeeklyDayPoint[] = Array.from({ length: 7 }, (_, i) => {
    const dayDate = new Date(
      weekStart.getFullYear(),
      weekStart.getMonth(),
      weekStart.getDate() + i
    );
    const key = formatLocalKey(dayDate);
    const studentSet = dailyStudentSets[key];
    return {
      dayShort: dayDate.toLocaleDateString("en-US", { weekday: "short" }),
      dayFull: dayDate.toLocaleDateString("en-US", { weekday: "long" }),
      dateLabel: dayDate.toLocaleDateString("en-US", {
        day: "numeric",
        month: "short",
      }),
      studentsMentored: studentSet ? studentSet.size : 0,
      sessionsCount: dailySessionCounts[key] || 0,
      isToday: key === todayKey,
    };
  });

  const mentorSignedUrlMap = await createSignedProfileImageUrls(
    mentors.map((m) => m.User?.ProfileImagePath)
  );

  const mentorsWithWorkload = [...mentors]
    .map((m) => {
      let completedMentees = 0;
      let pendingMentees = 0;
      let overdueMentees = 0;

      for (const sm of m.StudentMentors) {
        assignedStudentIds.add(sm.StudentID);
        const last = sm.MentoringSessions[0];
        if (!last) {
          pendingMentees += 1;
          continue;
        }
        const isOverdue = Boolean(
          last.NextMentoringDate && last.NextMentoringDate < windowStart
        );
        const isAbsent = last.AttendanceStatusID === AttendanceStatusIds.ABSENT;
        if (isOverdue) overdueMentees += 1;
        if (isAbsent || isOverdue) {
          pendingMentees += 1;
        } else if (last.AttendanceStatusID === AttendanceStatusIds.PRESENT) {
          completedMentees += 1;
        } else {
          pendingMentees += 1;
        }
      }

      return {
        MentorSID: m.MentorSID,
        MentorName: m.User.Name,
        departmentName: m.Department?.DepartmentName ?? null,
        activeMentees: m.StudentMentors.length,
        completedMentees,
        pendingMentees,
        overdueMentees,
        sessionsThisMonth: sessionsThisMonthByMentor[m.MentorID] || 0,
        profileImageUrl: m.User?.ProfileImagePath
          ? mentorSignedUrlMap[m.User.ProfileImagePath] ?? null
          : null,
      };
    })
    .sort((a, b) => b.activeMentees - a.activeMentees);

  const unassignedStudents = Math.max(0, studentCount - assignedStudentIds.size);
  const idleMentorsCount = mentorsWithWorkload.filter(
    (m) => m.activeMentees > 0 && m.sessionsThisMonth === 0
  ).length;

  const chartData = Object.entries(deptCounts).map(([name, count]) => ({
    name,
    count,
  }));

  const participationRate =
    studentCount > 0 ? Math.round((studentsWithSessions / studentCount) * 100) : 0;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Stats Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          icon={GraduationCap}
          label="Active Students"
          value={studentCount.toLocaleString("en-IN")}
          badgeText={unassignedStudents > 0 ? `${unassignedStudents} unassigned` : "All assigned"}
          badgeVariant={unassignedStudents > 0 ? "warning" : "success"}
          subtext="enrolled"
          href="/admin/students"
        />
        <StatCard
          icon={Users}
          label="Total Mentors"
          value={mentorCount.toLocaleString("en-IN")}
          badgeText={idleMentorsCount > 0 ? `${idleMentorsCount} idle this mo.` : "Active"}
          badgeVariant={idleMentorsCount > 0 ? "warning" : "success"}
          subtext="registered"
          href="/admin/mentors"
        />
        <StatCard
          icon={MessageSquare}
          label="Total Sessions"
          value={sessions.toLocaleString("en-IN")}
          badgeText={`${participationRate}% reach`}
          badgeVariant="secondary"
          subtext="all time"
          href="/admin/reports"
        />
        <StatCard
          icon={AlertTriangle}
          label="At-Risk Watchlist"
          value={atRiskCount.toLocaleString("en-IN")}
          badgeText={
            belowThresholdCount > 0
              ? `${belowThresholdCount} < ${thresholdPct}%`
              : "Healthy"
          }
          badgeVariant={atRiskCount > 0 ? "destructive" : "success"}
          subtext="flagged"
          href="/admin/at-risk"
        />
      </section>

      {/* Action Needed Highlights */}
      {(unassignedStudents > 0 || idleMentorsCount > 0 || atRiskCount > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {unassignedStudents > 0 && (
            <Link
              href="/admin/mentors/assignmentor"
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 hover:bg-amber-500/10 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <UserX className="size-5 text-amber-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">
                    {unassignedStudents} Unassigned Student
                    {unassignedStudents === 1 ? "" : "s"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Assign a mentor to begin tracking
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 text-muted-foreground shrink-0" />
            </Link>
          )}
          {idleMentorsCount > 0 && (
            <a
              href="#mentor-workload"
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 hover:bg-muted/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Clock className="size-5 text-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">
                    {idleMentorsCount} Mentor
                    {idleMentorsCount === 1 ? "" : "s"} · 0 Sessions This Month
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Review workload accountability below
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 text-muted-foreground shrink-0" />
            </a>
          )}
          {atRiskCount > 0 && (
            <Link
              href="/admin/at-risk"
              className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 hover:bg-destructive/10 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <AlertTriangle className="size-5 text-destructive shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">
                    {atRiskCount} Student{atRiskCount === 1 ? "" : "s"} Need
                    Attention
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Stress, absences, or &lt; {thresholdPct}% attendance
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 text-muted-foreground shrink-0" />
            </Link>
          )}
        </section>
      )}

      {/* Automated Reminders Card */}
      {entitlements.features.featEmailReminders && (
        <SendRemindersCard
          upcomingCountTwoDays={upcomingCountTwoDays}
          upcomingCountSevenDays={upcomingCountSevenDays}
          defaultDaysAhead={reminderLeadDays}
          emailRemindersDisabled={emailRemindersDisabled}
        />
      )}

      {/* Weekly Mentoring Graph */}
      <WeeklyMentoringChart data={weeklyData} />

      {/* Analytics Visualization Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart: Sessions by Dept */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Sessions by Department</CardTitle>
              <Badge variant="secondary" className="text-[10px]">
                Live Data
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between h-48 gap-4">
              {chartData.length > 0 ? (
                chartData.map((dept, i) => {
                  const maxCount = Math.max(...chartData.map((d) => d.count), 1);
                  const barHeight = (dept.count / maxCount) * 100;
                  return (
                    <div
                      key={i}
                      className="flex-1 flex flex-col items-center gap-2 h-full"
                    >
                      <div className="w-full bg-muted rounded-t-lg relative h-full overflow-hidden">
                        <div
                          className="absolute bottom-0 w-full bg-primary rounded-t-lg transition-all hover:bg-primary/80 flex items-center justify-center"
                          style={{ height: `${barHeight}%` }}
                        >
                          {barHeight > 15 && (
                            <span className="text-[10px] font-bold text-primary-foreground mb-1">
                              {dept.count}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className="text-[10px] font-bold text-muted-foreground truncate w-full text-center"
                        title={dept.name}
                      >
                        {dept.name.substring(0, 4).toUpperCase()}
                      </span>
                    </div>
                  );
                })
              ) : (
                <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm italic">
                  No session data available
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Engagement Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Engagement Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-muted-foreground">
                  Student Participation Rate
                </span>
                <span className="font-bold">{participationRate}%</span>
              </div>
              <div className="w-full bg-muted rounded-full h-2">
                <div
                  className="bg-primary h-2 rounded-full transition-all duration-500"
                  style={{ width: `${participationRate}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border text-xs">
              <div>
                <p className="text-muted-foreground">Assigned Students</p>
                <p className="text-lg font-bold text-foreground mt-0.5">
                  {assignedStudentIds.size.toLocaleString("en-IN")} /{" "}
                  {studentCount.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Attendance Threshold</p>
                <p className="text-lg font-bold text-foreground mt-0.5">
                  {thresholdPct}%
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Mentor Workload & Accountability */}
      <div id="mentor-workload">
        <CurrentMentorStatusCard mentors={mentorsWithWorkload} />
      </div>
    </div>
  );
}
