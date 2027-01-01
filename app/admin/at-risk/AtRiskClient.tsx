"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarX2,
  Eye,
  HeartPulse,
  Mail,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import { Card, CardContent } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { ThemedSelect } from "@/app/components/ui/themed-select";
import { EmptyState } from "@/app/components/EmptyState";
import { PaginationBar } from "@/app/components/PaginationBar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/app/components/ui/table";

export type RiskReason =
  | "HIGH_STRESS"
  | "CONSECUTIVE_ABSENT"
  | "LOW_ATTENDANCE";

export interface AtRiskStudentRow {
  studentSid: string;
  name: string;
  email: string;
  enrollmentNo: string;
  currentSem: number | null;
  departmentSid: string;
  departmentName: string;
  mentorName: string | null;
  attendancePct: number | null;
  totalSessions: number;
  presentSessions: number;
  consecutiveAbsences: number;
  latestStressHigh: boolean;
  lastSessionDate: string | null;
  reasons: RiskReason[];
  riskScore: number;
  profileImageUrl: string | null;
}

interface AtRiskClientProps {
  students: AtRiskStudentRow[];
  departments: Array<{ sid: string; name: string }>;
  semesters: number[];
  thresholdPct: number;
  canEmail: boolean;
}

const REASON_META: Record<
  RiskReason,
  { label: string; variant: "destructive" | "warning" | "secondary" }
> = {
  HIGH_STRESS: { label: "High Stress", variant: "destructive" },
  CONSECUTIVE_ABSENT: { label: "2+ Absent", variant: "warning" },
  LOW_ATTENDANCE: { label: "Low Attendance", variant: "secondary" },
};

function formatDateLabel(isoDate: string | null): string {
  if (!isoDate) return "—";
  const d = new Date(`${isoDate}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export default function AtRiskClient({
  students,
  departments,
  semesters,
  thresholdPct,
  canEmail,
}: AtRiskClientProps) {
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [semFilter, setSemFilter] = useState("ALL");
  const [reasonFilter, setReasonFilter] = useState("ALL");
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const counts = useMemo(() => {
    let highStress = 0;
    let consecutiveAbsent = 0;
    let lowAttendance = 0;
    for (const s of students) {
      if (s.reasons.includes("HIGH_STRESS")) highStress += 1;
      if (s.reasons.includes("CONSECUTIVE_ABSENT")) consecutiveAbsent += 1;
      if (s.reasons.includes("LOW_ATTENDANCE")) lowAttendance += 1;
    }
    return { total: students.length, highStress, consecutiveAbsent, lowAttendance };
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (deptFilter !== "ALL" && s.departmentSid !== deptFilter) return false;
      if (semFilter !== "ALL" && String(s.currentSem ?? "") !== semFilter)
        return false;
      if (
        reasonFilter !== "ALL" &&
        !s.reasons.includes(reasonFilter as RiskReason)
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${s.name} ${s.email} ${s.enrollmentNo} ${s.departmentName} ${s.mentorName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, search, deptFilter, semFilter, reasonFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const visibleSids = paginated.map((s) => s.studentSid);
  const allVisibleSelected =
    visibleSids.length > 0 && visibleSids.every((id) => selected.includes(id));

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      setSelected((prev) => prev.filter((id) => !visibleSids.includes(id)));
    } else {
      setSelected((prev) => Array.from(new Set([...prev, ...visibleSids])));
    }
  };

  const toggleOne = (sid: string) => {
    setSelected((prev) =>
      prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
    );
  };

  const hasFilters =
    search.trim() !== "" ||
    deptFilter !== "ALL" ||
    semFilter !== "ALL" ||
    reasonFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setDeptFilter("ALL");
    setSemFilter("ALL");
    setReasonFilter("ALL");
    setPage(1);
  };

  const emailSelectedHref = `/admin/emails?audience=STUDENTS&studentSid=${encodeURIComponent(
    selected.join(",")
  )}&subject=${encodeURIComponent("Mentoring Support Follow-up")}`;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            At-Risk Students Watchlist
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Automatically flags active students with high stress, 2+ consecutive
            absences, or mentoring attendance below{" "}
            <strong className="text-foreground">{thresholdPct}%</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/settings">
            <Button variant="outline" size="sm" className="gap-2">
              <Settings className="size-4" />
              Threshold: {thresholdPct}%
            </Button>
          </Link>
          {canEmail && selected.length > 0 && (
            <Link href={emailSelectedHref}>
              <Button size="sm" className="gap-2">
                <Mail className="size-4" />
                Email Selected ({selected.length})
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Flagged Students
              </p>
              <p className="text-3xl font-bold text-foreground mt-1">
                {counts.total}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted">
              <AlertTriangle className="size-5 text-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                High Stress
              </p>
              <p className="text-3xl font-bold text-destructive mt-1">
                {counts.highStress}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-destructive/10">
              <HeartPulse className="size-5 text-destructive" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                2+ Consecutive Absent
              </p>
              <p className="text-3xl font-bold text-amber-600 mt-1">
                {counts.consecutiveAbsent}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-amber-500/10">
              <CalendarX2 className="size-5 text-amber-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Below {thresholdPct}% Attendance
              </p>
              <p className="text-3xl font-bold text-foreground mt-1">
                {counts.lowAttendance}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted">
              <TrendingDown className="size-5 text-foreground" />
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search student, enrollment, or mentor..."
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 lg:w-[540px]">
            <ThemedSelect
              ariaLabel="Filter by department"
              value={deptFilter}
              onChange={(v) => {
                setDeptFilter(v);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "All Departments" },
                ...departments.map((d) => ({ value: d.sid, label: d.name })),
              ]}
            />
            <ThemedSelect
              ariaLabel="Filter by semester"
              value={semFilter}
              onChange={(v) => {
                setSemFilter(v);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "All Semesters" },
                ...semesters.map((sem) => ({
                  value: String(sem),
                  label: `Semester ${sem}`,
                })),
              ]}
            />
            <ThemedSelect
              ariaLabel="Filter by risk reason"
              value={reasonFilter}
              onChange={(v) => {
                setReasonFilter(v);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "All Risk Flags" },
                { value: "HIGH_STRESS", label: "High Stress" },
                { value: "CONSECUTIVE_ABSENT", label: "2+ Absent" },
                { value: "LOW_ATTENDANCE", label: `Below ${thresholdPct}%` },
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

      {/* Table */}
      <Card>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="size-6" />}
            title={
              students.length === 0
                ? "No at-risk students right now"
                : "No students match your filters"
            }
            description={
              students.length === 0
                ? `All active students with recorded sessions are above ${thresholdPct}% attendance with no active high-stress or consecutive absence flags.`
                : "Try clearing one or more filters to view other flagged students."
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                {canEmail && (
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all visible students"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      className="size-4 accent-primary cursor-pointer"
                    />
                  </TableHead>
                )}
                <TableHead>Student</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Mentor</TableHead>
                <TableHead>Attendance</TableHead>
                <TableHead>Risk Flags</TableHead>
                <TableHead>Last Session</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((s) => (
                <TableRow key={s.studentSid}>
                  {canEmail && (
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Select ${s.name}`}
                        checked={selected.includes(s.studentSid)}
                        onChange={() => toggleOne(s.studentSid)}
                        className="size-4 accent-primary cursor-pointer"
                      />
                    </TableCell>
                  )}
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <ProfileAvatar
                        name={s.name}
                        src={s.profileImageUrl}
                        className="size-9"
                      />
                      <div>
                        <div className="text-sm font-bold text-foreground">
                          {s.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {s.enrollmentNo} · {s.email}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">{s.departmentName}</div>
                    {s.currentSem ? (
                      <div className="text-xs text-muted-foreground">
                        Sem {s.currentSem}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-sm">
                    {s.mentorName || (
                      <span className="text-muted-foreground">Unassigned</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {s.attendancePct !== null ? (
                      <div>
                        <span
                          className={`text-sm font-bold ${
                            s.attendancePct < thresholdPct
                              ? "text-destructive"
                              : "text-foreground"
                          }`}
                        >
                          {s.attendancePct}%
                        </span>
                        <div className="text-xs text-muted-foreground">
                          {s.presentSessions}/{s.totalSessions} present
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {s.reasons.map((r) => (
                        <Badge key={r} variant={REASON_META[r].variant}>
                          {r === "CONSECUTIVE_ABSENT"
                            ? `${s.consecutiveAbsences} Absent`
                            : REASON_META[r].label}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateLabel(s.lastSessionDate)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link href={`/admin/students/${s.studentSid}`}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          title="View Student Profile"
                        >
                          <Eye className="size-4" />
                        </Button>
                      </Link>
                      {canEmail && (
                        <Link
                          href={`/admin/emails?audience=STUDENTS&studentSid=${encodeURIComponent(
                            s.studentSid
                          )}&subject=${encodeURIComponent(
                            "Mentoring Support Follow-up"
                          )}`}
                        >
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            title="Send Follow-up Email"
                          >
                            <Mail className="size-4" />
                          </Button>
                        </Link>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <PaginationBar
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={pageSize}
          itemLabel="students"
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(1);
          }}
        />
      </Card>
    </div>
  );
}
