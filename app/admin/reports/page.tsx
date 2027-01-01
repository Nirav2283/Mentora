import React from 'react';
import { redirect } from 'next/navigation';
import { prisma } from '@/app/lib/prisma';
import { getSessionUser } from '@/app/lib/auth';
import { getCollegeEntitlements } from '@/app/lib/planEntitlements';
import { createSignedProfileImageUrl } from '@/app/lib/supabaseStorage';
import { FeatureLockedNotice } from '@/app/components/LimitReachedModal';
import {
  ActivityStatusIds,
  AttendanceStatusIds,
  StressLevelIds,
} from '@/app/lib/schemaCodes';
import ReportsClient from '../../ui/ReportsClient';

export const dynamic = 'force-dynamic';

const ReportsPage = async () => {
  const user = await getSessionUser();
  if (!user || user.Role !== 'ADMIN') redirect('/login');

  const CollegeID = user.CollegeID;
  const entitlements = await getCollegeEntitlements(CollegeID);
  if (!entitlements.features.featReportsAnalytics) {
    return (
      <FeatureLockedNotice
        featureName="Reports & Analytics"
        planName={entitlements.planName}
        hasActivePlan={entitlements.hasActivePlan}
      />
    );
  }

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);
  const currentYear = now.getFullYear();
  const startOfMonth = new Date(currentYear, now.getMonth(), 1);
  const endOfMonth = new Date(currentYear, now.getMonth() + 1, 0, 23, 59, 59, 999);

  const [
    totalStudents,
    totalMentors,
    totalSessions,
    activeStudentMentors,
    monthlySessions,
    sessionsWithStatus,
    presentSessions,
    mentorFeedbackAgg,
    college,
    collegeLogoUrl,
    collegeSettings,
    departments,
    allDeptSessions,
  ] = await Promise.all([
    prisma.students.count({ where: { CollegeID, ActivityStatusID: ActivityStatusIds.ACTIVE } }),
    prisma.mentors.count({ where: { CollegeID } }),
    prisma.mentoringSessions.count({ where: { StudentMentor: { CollegeID } } }),
    prisma.studentMentors.findMany({
      where: {
        CollegeID,
        Student: { ActivityStatusID: ActivityStatusIds.ACTIVE },
        FromDate: { lte: todayEnd },
        OR: [{ ToDate: null }, { ToDate: { gt: now } }],
      },
      select: {
        StudentMentorID: true,
        MentoringSessions: {
          orderBy: [{ DateOfMentoring: 'desc' }, { CreatedAt: 'desc' }],
          take: 1,
          select: {
            NextMentoringDate: true,
            AttendanceStatusID: true,
          },
        },
      },
    }),
    prisma.mentoringSessions.count({
      where: {
        StudentMentor: { CollegeID },
        DateOfMentoring: { gte: startOfMonth, lte: endOfMonth },
      },
    }),
    prisma.mentoringSessions.count({
      where: {
        StudentMentor: { CollegeID },
        AttendanceStatusID: { not: null },
      },
    }),
    prisma.mentoringSessions.count({
      where: {
        StudentMentor: { CollegeID },
        AttendanceStatusID: AttendanceStatusIds.PRESENT,
      },
    }),
    prisma.mentors.aggregate({
      where: { CollegeID, Feedback: { not: null } },
      _avg: { Feedback: true },
    }),
    prisma.colleges.findUnique({
      where: { CollegeID },
      select: { CollegeName: true },
    }),
    entitlements.features.featCustomBranding
      ? createSignedProfileImageUrl(user.college.LogoPath)
      : Promise.resolve(null),
    prisma.collegeSettings
      .findUnique({
        where: { CollegeID },
        select: { AcademicYear: true, AttendanceThresholdPct: true },
      })
      .catch(() => null),
    prisma.departments.findMany({
      where: { CollegeID },
      orderBy: { DepartmentName: 'asc' },
      select: {
        DepartmentID: true,
        DepartmentSID: true,
        DepartmentName: true,
        DepartmentCode: true,
        _count: {
          select: {
            Students: { where: { ActivityStatusID: ActivityStatusIds.ACTIVE } },
            Mentors: true,
          },
        },
      },
    }),
    prisma.mentoringSessions.findMany({
      where: { StudentMentor: { CollegeID } },
      select: {
        DateOfMentoring: true,
        AttendanceStatusID: true,
        StressLevelID: true,
        IsParentPresent: true,
        NextMentoringDate: true,
        StudentMentor: {
          select: {
            StudentID: true,
            Student: { select: { DepartmentID: true } },
            Mentor: { select: { DepartmentID: true } },
          },
        },
      },
    }),
  ]);

  const pendingSessions = activeStudentMentors.filter((sm) => {
    const lastSession = sm.MentoringSessions[0];
    if (!lastSession) return true;
    const isAbsent = lastSession.AttendanceStatusID === AttendanceStatusIds.ABSENT;
    const isOverdue = Boolean(
      lastSession.NextMentoringDate && lastSession.NextMentoringDate < todayStart
    );
    return isAbsent || isOverdue;
  }).length;

  const attendanceStats =
    sessionsWithStatus > 0 ? (presentSessions / sessionsWithStatus) * 100 : 0;

  const avgRatingMentor = mentorFeedbackAgg._avg.Feedback
    ? mentorFeedbackAgg._avg.Feedback.toFixed(1)
    : 'N/A';

  const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  type MonthBucket = {
    total: number;
    present: number;
    absent: number;
    pending: number;
    highStress: number;
    studentIds: Set<number>;
  };

  const yearBuckets = new Map<number, MonthBucket[]>();
  const getOrCreateYear = (yr: number) => {
    let arr = yearBuckets.get(yr);
    if (!arr) {
      arr = Array.from({ length: 12 }, () => ({
        total: 0,
        present: 0,
        absent: 0,
        pending: 0,
        highStress: 0,
        studentIds: new Set<number>(),
      }));
      yearBuckets.set(yr, arr);
    }
    return arr;
  };

  // Always provide current year and previous year for comparison
  getOrCreateYear(currentYear);
  getOrCreateYear(currentYear - 1);

  let highStressCases = 0;
  let highStressFollowedUp = 0;
  let parentMeetings = 0;
  let absentSessions = 0;
  const studentAttendanceAgg = new Map<number, { present: number; total: number }>();
  const deptSessionAgg = new Map<
    number,
    { total: number; present: number; withStatus: number; highStress: number; parentMeetings: number }
  >();

  const deptSidById = new Map<number, string>();
  for (const d of departments) {
    deptSidById.set(d.DepartmentID, d.DepartmentSID);
  }

  const sessionRecords: Array<{
    date: string | null;
    attendance: 'P' | 'A' | null;
    highStress: boolean;
    parentPresent: boolean;
    deptSid: string | null;
  }> = [];

  for (const s of allDeptSessions) {
    const isHigh = s.StressLevelID === StressLevelIds.HIGH;
    const isParent = s.IsParentPresent === 1;
    if (isHigh) {
      highStressCases++;
      if (s.NextMentoringDate) highStressFollowedUp++;
    }
    if (isParent) parentMeetings++;
    if (s.AttendanceStatusID === AttendanceStatusIds.ABSENT) absentSessions++;

    if (s.AttendanceStatusID !== null) {
      const stuAgg = studentAttendanceAgg.get(s.StudentMentor.StudentID) ?? {
        present: 0,
        total: 0,
      };
      stuAgg.total++;
      if (s.AttendanceStatusID === AttendanceStatusIds.PRESENT) stuAgg.present++;
      studentAttendanceAgg.set(s.StudentMentor.StudentID, stuAgg);
    }

    const deptId =
      s.StudentMentor.Student.DepartmentID ?? s.StudentMentor.Mentor.DepartmentID;
    sessionRecords.push({
      date: s.DateOfMentoring ? new Date(s.DateOfMentoring).toISOString().slice(0, 10) : null,
      attendance:
        s.AttendanceStatusID === AttendanceStatusIds.PRESENT
          ? 'P'
          : s.AttendanceStatusID === AttendanceStatusIds.ABSENT
            ? 'A'
            : null,
      highStress: isHigh,
      parentPresent: isParent,
      deptSid: deptId ? deptSidById.get(deptId) ?? null : null,
    });

    if (s.DateOfMentoring) {
      const dt = new Date(s.DateOfMentoring);
      const yr = dt.getFullYear();
      const mo = dt.getMonth();
      const bucket = getOrCreateYear(yr)[mo];
      bucket.total++;
      if (s.AttendanceStatusID === AttendanceStatusIds.PRESENT) {
        bucket.present++;
      } else if (s.AttendanceStatusID === AttendanceStatusIds.ABSENT) {
        bucket.absent++;
      } else {
        bucket.pending++;
      }
      if (s.StressLevelID === StressLevelIds.HIGH) {
        bucket.highStress++;
      }
      bucket.studentIds.add(s.StudentMentor.StudentID);
    }

    if (!deptId) continue;

    const entry = deptSessionAgg.get(deptId) ?? {
      total: 0,
      present: 0,
      withStatus: 0,
      highStress: 0,
      parentMeetings: 0,
    };
    entry.total++;
    if (s.AttendanceStatusID != null) {
      entry.withStatus++;
      if (s.AttendanceStatusID === AttendanceStatusIds.PRESENT) entry.present++;
    }
    if (s.StressLevelID === StressLevelIds.HIGH) entry.highStress++;
    if (s.IsParentPresent === 1) entry.parentMeetings++;
    deptSessionAgg.set(deptId, entry);
  }

  // Reflect live pending students count (from Mentor Dashboard logic) in the current month's bucket
  getOrCreateYear(currentYear)[now.getMonth()].pending = pendingSessions;

  const availableYears = Array.from(yearBuckets.keys()).sort((a, b) => b - a);
  const yearlyMonthlyStats: Record<
    number,
    Array<{
      monthIndex: number;
      month: string;
      total: number;
      present: number;
      absent: number;
      pending: number;
      highStress: number;
      uniqueStudents: number;
    }>
  > = {};

  for (const yr of availableYears) {
    const buckets = yearBuckets.get(yr)!;
    yearlyMonthlyStats[yr] = buckets.map((b, idx) => ({
      monthIndex: idx,
      month: MONTH_LABELS[idx],
      total: b.total,
      present: b.present,
      absent: b.absent,
      pending: b.pending,
      highStress: b.highStress,
      uniqueStudents: b.studentIds.size,
    }));
  }

  const attendanceThresholdPct =
    typeof collegeSettings?.AttendanceThresholdPct === 'number'
      ? collegeSettings.AttendanceThresholdPct
      : 75;
  const academicYear = collegeSettings?.AcademicYear || `${currentYear}-${String((currentYear + 1) % 100).padStart(2, '0')}`;

  let belowThresholdStudents = 0;
  for (const agg of studentAttendanceAgg.values()) {
    if (agg.total > 0 && (agg.present / agg.total) * 100 < attendanceThresholdPct) {
      belowThresholdStudents++;
    }
  }

  const departmentStats = departments.map((d) => {
    const agg = deptSessionAgg.get(d.DepartmentID) ?? {
      total: 0,
      present: 0,
      withStatus: 0,
      highStress: 0,
      parentMeetings: 0,
    };
    return {
      departmentSid: d.DepartmentSID,
      departmentName: d.DepartmentName,
      departmentCode: d.DepartmentCode,
      totalStudents: d._count.Students,
      totalMentors: d._count.Mentors,
      totalSessions: agg.total,
      highStressCases: agg.highStress,
      parentMeetings: agg.parentMeetings,
      attendanceRate: agg.withStatus > 0 ? (agg.present / agg.withStatus) * 100 : 0,
    };
  });

  return (
    <ReportsClient
      collegeName={college?.CollegeName || 'College'}
      collegeLogoUrl={collegeLogoUrl}
      academicYear={academicYear}
      attendanceThresholdPct={attendanceThresholdPct}
      belowThresholdStudents={belowThresholdStudents}
      parentMeetings={parentMeetings}
      highStressFollowedUp={highStressFollowedUp}
      totalStudents={totalStudents}
      totalMentors={totalMentors}
      totalSessions={totalSessions}
      pendingSessions={pendingSessions}
      presentSessions={presentSessions}
      absentSessions={absentSessions}
      avgRatingMentor={avgRatingMentor}
      monthlySessions={monthlySessions}
      attendanceStats={attendanceStats}
      highStressCases={highStressCases}
      departmentStats={departmentStats}
      availableYears={availableYears}
      yearlyMonthlyStats={yearlyMonthlyStats}
      sessionRecords={sessionRecords}
      canPrintRecords={entitlements.features.featPrintRecords}
    />
  );
};

export default ReportsPage;
