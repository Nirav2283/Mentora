"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Calendar, Users, Clock, Eye, CheckCircle2 } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/table";
import { EmptyState } from "@/app/components/EmptyState";
import { PaginationBar } from "@/app/components/PaginationBar";

export interface UpcomingMeetingRow {
  studentMentorSid: string;
  studentSid: string;
  studentName: string;
  enrollmentNo: string;
  departmentName: string | null;
  profileImageUrl: string | null;
  nextMentoringDate: string | null;
}

export interface PendingStudentRow {
  studentMentorSid: string;
  studentSid: string;
  studentName: string;
  enrollmentNo: string;
  departmentName: string | null;
  profileImageUrl: string | null;
  fromDate: string;
  isUnmentored: boolean;
  isAbsent: boolean;
  missedDate: string | null;
  daysRemaining: number | null;
}

export interface UpcomingPairingRow {
  studentMentorSid: string;
  studentSid: string;
  studentName: string;
  enrollmentNo: string;
  departmentName: string | null;
  currentSem: number | null;
  profileImageUrl: string | null;
  fromDate: string;
}

export interface CompletedStudentRow {
  studentMentorSid: string;
  studentSid: string;
  studentName: string;
  enrollmentNo: string;
  departmentName: string | null;
  profileImageUrl: string | null;
  lastSessionDate: string | null;
  nextMentoringDate: string | null;
}

interface Props {
  upcomingMeetings: UpcomingMeetingRow[];
  pendingStudents: PendingStudentRow[];
  completedStudents: CompletedStudentRow[];
  upcomingPairings: UpcomingPairingRow[];
}

export default function MentorDashboardTablesClient({
  upcomingMeetings,
  pendingStudents,
  completedStudents,
  upcomingPairings,
}: Props) {
  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
  const [upcomingPage, setUpcomingPage] = useState(1);
  const [upcomingPageSize, setUpcomingPageSize] = useState(5);

  const [pendingPage, setPendingPage] = useState(1);
  const [pendingPageSize, setPendingPageSize] = useState(5);

  const [pairingsPage, setPairingsPage] = useState(1);
  const [pairingsPageSize, setPairingsPageSize] = useState(5);

  const [completedPage, setCompletedPage] = useState(1);
  const [completedPageSize, setCompletedPageSize] = useState(5);

  const safeUpcomingPage = Math.min(
    upcomingPage,
    Math.max(1, Math.ceil(upcomingMeetings.length / upcomingPageSize))
  );
  const pagedUpcoming = upcomingMeetings.slice(
    (safeUpcomingPage - 1) * upcomingPageSize,
    safeUpcomingPage * upcomingPageSize
  );

  const safePendingPage = Math.min(
    pendingPage,
    Math.max(1, Math.ceil(pendingStudents.length / pendingPageSize))
  );
  const pagedPending = pendingStudents.slice(
    (safePendingPage - 1) * pendingPageSize,
    safePendingPage * pendingPageSize
  );

  const safePairingsPage = Math.min(
    pairingsPage,
    Math.max(1, Math.ceil(upcomingPairings.length / pairingsPageSize))
  );
  const pagedPairings = upcomingPairings.slice(
    (safePairingsPage - 1) * pairingsPageSize,
    safePairingsPage * pairingsPageSize
  );

  const safeCompletedPage = Math.min(
    completedPage,
    Math.max(1, Math.ceil(completedStudents.length / completedPageSize))
  );
  const pagedCompleted = completedStudents.slice(
    (safeCompletedPage - 1) * completedPageSize,
    safeCompletedPage * completedPageSize
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Mentoring */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="size-5 text-foreground" />
              Upcoming Mentoring
            </CardTitle>
            <Badge variant="secondary">{upcomingMeetings.length}</Badge>
          </CardHeader>
          {upcomingMeetings.length === 0 ? (
            <EmptyState
              icon={<Calendar className="size-6" />}
              title="No upcoming mentoring sessions"
              description="This mentor has no upcoming scheduled mentoring sessions right now."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Scheduled Date</TableHead>
                    <TableHead>Student Name</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedUpcoming.map((row) => (
                    <TableRow key={row.studentMentorSid} className="group">
                      <TableCell className="text-sm font-medium whitespace-nowrap">
                        {row.nextMentoringDate
                          ? fmtDate(row.nextMentoringDate)
                          : "Never Mentored"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ProfileAvatar
                            name={row.studentName}
                            src={row.profileImageUrl}
                            size="sm"
                          />
                          <div>
                            <div className="text-sm font-bold text-foreground">
                              {row.studentName}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.enrollmentNo}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Badge variant="secondary">Upcoming</Badge>
                          <Link href={`/admin/students/${row.studentSid}`}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-foreground"
                              title="View Student Profile"
                            >
                              <Eye className="size-4" />
                            </Button>
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                currentPage={safeUpcomingPage}
                totalItems={upcomingMeetings.length}
                pageSize={upcomingPageSize}
                itemLabel="meetings"
                onPageChange={setUpcomingPage}
                onPageSizeChange={(size) => {
                  setUpcomingPageSize(size);
                  setUpcomingPage(1);
                }}
              />
            </>
          )}
        </Card>

        {/* Pending Students */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Users className="size-5 text-foreground" />
              Pending Students
            </CardTitle>
            <Badge variant={pendingStudents.length > 0 ? "warning" : "secondary"}>
              {pendingStudents.length}
            </Badge>
          </CardHeader>
          {pendingStudents.length === 0 ? (
            <EmptyState
              icon={<Users className="size-6" />}
              title="No pending students"
              description="All active mentees are up to date with their recent sessions."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Student Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedPending.map((row) => {
                    const isExpiringSoon =
                      row.daysRemaining !== null &&
                      row.daysRemaining >= 0 &&
                      row.daysRemaining <= 7;

                    return (
                      <TableRow
                        key={row.studentMentorSid}
                        className={
                          isExpiringSoon
                            ? "bg-amber-500/5 hover:bg-amber-500/10"
                            : undefined
                        }
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <ProfileAvatar
                              name={row.studentName}
                              src={row.profileImageUrl}
                              size="sm"
                            />
                            <div>
                              <div className="text-sm font-bold text-foreground">
                                {row.studentName}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {row.enrollmentNo}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.isUnmentored ? (
                              <Badge variant="warning">
                                Paired: {fmtDate(row.fromDate)} · Not mentored
                              </Badge>
                            ) : row.isAbsent ? (
                              <Badge variant="destructive">Absent in last session</Badge>
                            ) : (
                              <Badge variant="warning">
                                Missed:{" "}
                                {row.missedDate
                                  ? fmtDate(row.missedDate)
                                  : "Scheduled"}
                              </Badge>
                            )}
                            {isExpiringSoon && row.daysRemaining !== null && (
                              <Badge
                                variant={row.daysRemaining <= 2 ? "destructive" : "outline"}
                                className={
                                  row.daysRemaining > 2
                                    ? "border-amber-500/50 bg-amber-50 text-amber-800"
                                    : undefined
                                }
                              >
                                {row.daysRemaining === 0
                                  ? "Ends today"
                                  : row.daysRemaining === 1
                                    ? "Ends in 1 day"
                                    : `Ends in ${row.daysRemaining} days`}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Link href={`/admin/students/${row.studentSid}`}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-foreground"
                              title="View Student Profile"
                            >
                              <Eye className="size-4" />
                            </Button>
                          </Link>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <PaginationBar
                currentPage={safePendingPage}
                totalItems={pendingStudents.length}
                pageSize={pendingPageSize}
                itemLabel="students"
                onPageChange={setPendingPage}
                onPageSizeChange={(size) => {
                  setPendingPageSize(size);
                  setPendingPage(1);
                }}
              />
            </>
          )}
        </Card>
      </div>

      {/* Completed Students & Upcoming Pairings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Completed Students */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-5 text-emerald-600" />
              Completed Students
            </CardTitle>
            <Badge variant="success">{completedStudents.length}</Badge>
          </CardHeader>
          {completedStudents.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="size-6" />}
              title="No completed students yet"
              description="Students marked Present with no overdue follow-up will appear here."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Student Name</TableHead>
                    <TableHead>Last Session</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedCompleted.map((row) => (
                    <TableRow key={row.studentMentorSid}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ProfileAvatar
                            name={row.studentName}
                            src={row.profileImageUrl}
                            size="sm"
                          />
                          <div>
                            <div className="text-sm font-bold text-foreground">
                              {row.studentName}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.enrollmentNo}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground font-medium whitespace-nowrap">
                        {row.lastSessionDate
                          ? fmtDate(row.lastSessionDate)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Badge variant="success">Completed</Badge>
                          <Link href={`/admin/students/${row.studentSid}`}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-foreground"
                              title="View Student Profile"
                            >
                              <Eye className="size-4" />
                            </Button>
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                currentPage={safeCompletedPage}
                totalItems={completedStudents.length}
                pageSize={completedPageSize}
                itemLabel="students"
                onPageChange={setCompletedPage}
                onPageSizeChange={(size) => {
                  setCompletedPageSize(size);
                  setCompletedPage(1);
                }}
              />
            </>
          )}
        </Card>

        {/* Upcoming Pairings */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Clock className="size-5 text-primary" />
              Upcoming Pairings
            </CardTitle>
            <Badge variant="secondary">{upcomingPairings.length}</Badge>
          </CardHeader>
          {upcomingPairings.length === 0 ? (
            <EmptyState
              icon={<Clock className="size-6" />}
              title="No upcoming pairings"
              description="All assigned students are already in active mentorship pairings."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Student Name</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Semester</TableHead>
                    <TableHead>Start Date</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedPairings.map((row) => (
                    <TableRow key={row.studentMentorSid}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ProfileAvatar
                            name={row.studentName}
                            src={row.profileImageUrl}
                            size="sm"
                          />
                          <div>
                            <div className="text-sm font-bold text-foreground">
                              {row.studentName}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.enrollmentNo}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {row.departmentName || "General"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground font-medium">
                        {row.currentSem ?? "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          Starts: {fmtDate(row.fromDate)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Link href={`/admin/students/${row.studentSid}`}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground hover:text-foreground"
                            title="View Student Profile"
                          >
                            <Eye className="size-4" />
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                currentPage={safePairingsPage}
                totalItems={upcomingPairings.length}
                pageSize={pairingsPageSize}
                itemLabel="pairings"
                onPageChange={setPairingsPage}
                onPageSizeChange={(size) => {
                  setPairingsPageSize(size);
                  setPairingsPage(1);
                }}
              />
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
