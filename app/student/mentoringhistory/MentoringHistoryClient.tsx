"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Eye,
  MessageSquare,
  Printer,
  RotateCcw,
  Search,
  TrendingUp,
} from "lucide-react";
import { EmptyState } from "@/app/components/EmptyState";
import { PaginationBar } from "@/app/components/PaginationBar";
import { Card, CardContent } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { ThemedSelect } from "@/app/components/ui/themed-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/app/components/ui/table";

export interface StudentHistoryRow {
  sid: string;
  dateIso: string | null;
  scheduledDateIso: string | null;
  mentorName: string;
  mentorPhotoUrl: string | null;
  agenda: string;
  attendanceStatus: "PRESENT" | "ABSENT" | null;
  isParentPresent: boolean;
  hasFeedback: boolean;
}

interface MentoringHistoryClientProps {
  sessions: StudentHistoryRow[];
  initialFeedbackFilter: "ALL" | "PENDING" | "SUBMITTED";
  attendanceRate: number | null;
  presentCount: number;
  conductedCount: number;
  performance: string;
  collegeName: string;
  collegeLogoUrl: string | null;
  studentSummary: {
    name: string;
    enrollmentNo: string;
    departmentName: string;
    currentSem: number | null;
  };
  canPrintRecords: boolean;
}

function formatDate(iso: string | null): string {
  if (!iso) return "TBA";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TBA";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export default function MentoringHistoryClient({
  sessions,
  initialFeedbackFilter,
  attendanceRate,
  presentCount,
  conductedCount,
  performance,
  collegeName,
  collegeLogoUrl,
  studentSummary,
  canPrintRecords,
}: MentoringHistoryClientProps) {
  const [search, setSearch] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState("ALL");
  const [feedbackFilter, setFeedbackFilter] = useState<string>(
    initialFeedbackFilter
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (attendanceFilter === "PRESENT" && s.attendanceStatus !== "PRESENT")
        return false;
      if (attendanceFilter === "ABSENT" && s.attendanceStatus !== "ABSENT")
        return false;
      if (attendanceFilter === "PENDING" && s.attendanceStatus !== null)
        return false;

      if (feedbackFilter === "PENDING") {
        if (!(s.attendanceStatus === "PRESENT" && !s.hasFeedback)) return false;
      } else if (feedbackFilter === "SUBMITTED") {
        if (!s.hasFeedback) return false;
      }

      if (q) {
        const hay = `${s.agenda} ${s.mentorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sessions, search, attendanceFilter, feedbackFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const hasFilters =
    search.trim() !== "" ||
    attendanceFilter !== "ALL" ||
    feedbackFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setAttendanceFilter("ALL");
    setFeedbackFilter("ALL");
    setPage(1);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Screen UI */}
      <div className="print:hidden space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-foreground text-3xl font-bold tracking-tight">
              Mentoring History
            </h1>
            <p className="text-muted-foreground text-sm max-w-2xl">
              Review your past and scheduled mentoring sessions, track attendance, and submit feedback.
            </p>
          </div>
          {canPrintRecords && sessions.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-2 shrink-0 w-fit"
            >
              <Printer className="size-4" />
              Print Summary
            </Button>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="size-12 rounded-xl bg-muted text-primary flex items-center justify-center shrink-0">
                <Calendar className="size-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  Total Sessions
                </p>
                <p className="text-2xl font-bold text-foreground">
                  {sessions.length}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="size-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="size-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  Attendance Rate
                </p>
                <p className="text-2xl font-bold text-foreground">
                  {attendanceRate !== null ? `${attendanceRate}%` : "—"}
                  {conductedCount > 0 && (
                    <span className="ml-2 text-xs font-medium text-muted-foreground">
                      ({presentCount}/{conductedCount})
                    </span>
                  )}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="size-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <TrendingUp className="size-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  Latest Evaluation
                </p>
                <p className="text-xl font-bold text-foreground">
                  {performance}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search & Filters */}
        {sessions.length > 0 && (
          <Card>
            <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by agenda or mentor..."
                  className="pl-9"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 lg:w-[380px]">
                <ThemedSelect
                  ariaLabel="Filter by attendance"
                  value={attendanceFilter}
                  onChange={(v) => {
                    setAttendanceFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: "ALL", label: "All Attendance" },
                    { value: "PRESENT", label: "Present" },
                    { value: "ABSENT", label: "Absent" },
                    { value: "PENDING", label: "Pending" },
                  ]}
                />
                <ThemedSelect
                  ariaLabel="Filter by feedback"
                  value={feedbackFilter}
                  onChange={(v) => {
                    setFeedbackFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: "ALL", label: "All Feedback" },
                    { value: "PENDING", label: "Feedback Pending" },
                    { value: "SUBMITTED", label: "Feedback Given" },
                  ]}
                />
              </div>
              {hasFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                  className="gap-1.5 shrink-0"
                >
                  <RotateCcw className="size-3.5" />
                  Reset
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* History Table */}
        <Card>
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Calendar className="size-6" />}
              title={
                sessions.length === 0
                  ? "No mentoring sessions yet"
                  : "No matching sessions"
              }
              description={
                sessions.length === 0
                  ? "Your mentoring session history will appear here once your mentor logs your first session."
                  : "Try clearing or changing your search and filter selections."
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Date</TableHead>
                    <TableHead>Mentor</TableHead>
                    <TableHead>Agenda</TableHead>
                    <TableHead>Attendance</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map((s) => (
                    <TableRow key={s.sid} className="group">
                      <TableCell className="font-semibold text-foreground whitespace-nowrap">
                        {formatDate(s.dateIso ?? s.scheduledDateIso)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ProfileAvatar
                            name={s.mentorName}
                            src={s.mentorPhotoUrl}
                            size="sm"
                          />
                          <span className="text-sm font-medium text-foreground">
                            {s.mentorName}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-sm">
                        <Link
                          href={`/student/mentoringhistory/${s.sid}`}
                          className="font-medium text-foreground hover:text-primary hover:underline transition-colors line-clamp-2"
                        >
                          {s.agenda}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {s.attendanceStatus === "PRESENT" ? (
                          <Badge variant="success">Present</Badge>
                        ) : s.attendanceStatus === "ABSENT" ? (
                          <Badge variant="destructive">Absent</Badge>
                        ) : (
                          <Badge variant="warning">Pending</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {s.attendanceStatus === "PRESENT" &&
                            (s.hasFeedback ? (
                              <Badge variant="secondary" className="gap-1">
                                <CheckCircle2 className="size-3 text-emerald-600" />
                                Feedback Given
                              </Badge>
                            ) : (
                              <Link
                                href={`/student/mentoringhistory/feedback/${s.sid}`}
                              >
                                <Button size="sm" className="text-xs gap-1.5">
                                  <MessageSquare className="size-3.5" />
                                  Give Feedback
                                </Button>
                              </Link>
                            ))}
                          <Link href={`/student/mentoringhistory/${s.sid}`}>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="View Session Details"
                              aria-label={`View session ${s.agenda}`}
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
                currentPage={safePage}
                totalItems={filtered.length}
                pageSize={pageSize}
                itemLabel="sessions"
                onPageChange={setPage}
                onPageSizeChange={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
              />
            </>
          )}
        </Card>
      </div>

      {/* Print-only Student-Safe Read-Only Summary (excludes confidential remarks) */}
      {canPrintRecords && (
        <div className="hidden print:block text-black bg-white font-sans text-[12px] leading-snug">
          <div className="flex items-start justify-between border-b-2 border-black pb-3 mb-5">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-neutral-600 font-semibold">
                Student Mentoring Attendance Summary
              </p>
              <h1 className="text-xl font-bold tracking-tight mt-0.5">
                {collegeName}
              </h1>
              <p className="text-xs text-neutral-700 mt-0.5">
                {studentSummary.name} · {studentSummary.enrollmentNo}
              </p>
            </div>
            <div className="text-right">
              {collegeLogoUrl ? (
                <img
                  src={collegeLogoUrl}
                  alt={collegeName}
                  className="h-12 max-w-[180px] w-auto object-contain object-right ml-auto mb-1"
                />
              ) : (
                <img
                  src="/Mentora.png"
                  alt="Mentora"
                  className="h-7 w-auto object-contain ml-auto mb-1"
                />
              )}
              <p className="text-[10px] text-neutral-600" suppressHydrationWarning>
                Generated:{" "}
                {new Date().toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Kolkata",
                })}
              </p>
            </div>
          </div>

          <table className="w-full border-collapse border border-neutral-400 mb-5 text-[11px]">
            <tbody>
              <tr>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Student Name
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {studentSummary.name}
                </td>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Enrollment No
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-mono font-bold">
                  {studentSummary.enrollmentNo}
                </td>
              </tr>
              <tr>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Department &amp; Sem
                </td>
                <td className="border border-neutral-400 px-3 py-2">
                  {studentSummary.departmentName}
                  {studentSummary.currentSem
                    ? ` · Sem ${studentSummary.currentSem}`
                    : ""}
                </td>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Attendance Rate
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {attendanceRate !== null
                    ? `${attendanceRate}% (${presentCount}/${conductedCount} conducted)`
                    : "No conducted sessions"}
                </td>
              </tr>
            </tbody>
          </table>

          <h2 className="text-xs font-bold uppercase tracking-wider mb-2">
            Session Attendance Record
          </h2>
          <table className="w-full border-collapse border border-neutral-400 text-[11px]">
            <thead>
              <tr className="bg-neutral-100">
                <th className="border border-neutral-400 px-2.5 py-2 text-left w-28">
                  Date
                </th>
                <th className="border border-neutral-400 px-2.5 py-2 text-left">
                  Mentor
                </th>
                <th className="border border-neutral-400 px-2.5 py-2 text-left">
                  Agenda
                </th>
                <th className="border border-neutral-400 px-2.5 py-2 text-center w-24">
                  Parent
                </th>
                <th className="border border-neutral-400 px-2.5 py-2 text-center w-24">
                  Attendance
                </th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.sid} className="break-inside-avoid">
                  <td className="border border-neutral-400 px-2.5 py-1.5">
                    {formatDate(s.dateIso ?? s.scheduledDateIso)}
                  </td>
                  <td className="border border-neutral-400 px-2.5 py-1.5">
                    {s.mentorName}
                  </td>
                  <td className="border border-neutral-400 px-2.5 py-1.5">
                    {s.agenda}
                  </td>
                  <td className="border border-neutral-400 px-2.5 py-1.5 text-center">
                    {s.isParentPresent ? "Yes" : "No"}
                  </td>
                  <td className="border border-neutral-400 px-2.5 py-1.5 text-center font-semibold">
                    {s.attendanceStatus === "PRESENT"
                      ? "Present"
                      : s.attendanceStatus === "ABSENT"
                        ? "Absent"
                        : "Pending"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-4 text-[10px] text-neutral-600">
            This is a read-only student attendance summary generated from Mentora records. Confidential faculty remarks are excluded.
          </p>

          {collegeLogoUrl && (
            <div className="mt-6 pt-2 border-t border-neutral-300 flex items-center justify-end gap-1.5 text-[9px] text-neutral-500">
              <span>Powered by</span>
              <img
                src="/Mentora.png"
                alt="Mentora"
                className="h-3.5 w-auto object-contain opacity-80"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
