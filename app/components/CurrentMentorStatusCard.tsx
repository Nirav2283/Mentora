"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { ThemedSelect } from "@/app/components/ui/themed-select";
import { UserX } from "lucide-react";
import { PaginationBar } from "@/app/components/PaginationBar";

export interface MentorStatusItem {
  MentorSID: string;
  MentorName: string;
  departmentName: string | null;
  activeMentees: number;
  completedMentees?: number;
  pendingMentees?: number;
  overdueMentees?: number;
  sessionsThisMonth: number;
  profileImageUrl?: string | null;
}

interface CurrentMentorStatusCardProps {
  mentors: MentorStatusItem[];
}

export default function CurrentMentorStatusCard({
  mentors,
}: CurrentMentorStatusCardProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [onlyIdle, setOnlyIdle] = useState(false);

  const departments = useMemo(() => {
    const names = new Set<string>();
    for (const m of mentors) {
      names.add(m.departmentName || "General");
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [mentors]);

  const filteredMentors = useMemo(() => {
    return mentors.filter((m) => {
      const dept = m.departmentName || "General";
      if (deptFilter !== "ALL" && dept !== deptFilter) return false;
      if (onlyIdle && !(m.activeMentees > 0 && m.sessionsThisMonth === 0)) {
        return false;
      }
      return true;
    });
  }, [mentors, deptFilter, onlyIdle]);

  if (mentors.length === 0) {
    return (
      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle>Mentor Workload &amp; Accountability</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
            <UserX className="size-5" />
          </div>
          <p className="text-sm font-semibold text-muted-foreground">
            No mentor Found
          </p>
        </CardContent>
      </Card>
    );
  }

  const totalPages = Math.max(1, Math.ceil(filteredMentors.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedMentors = filteredMentors.slice(startIdx, startIdx + pageSize);

  return (
    <Card>
      <CardHeader className="border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle>Mentor Workload &amp; Accountability</CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            Completion rate, pending/overdue mentees, and monthly activity per mentor
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-48">
            <ThemedSelect
              ariaLabel="Filter mentors by department"
              value={deptFilter}
              onChange={(val) => {
                setDeptFilter(val);
                setPage(1);
              }}
              triggerClassName="h-9 text-xs bg-background"
              options={[
                { value: "ALL", label: "All Departments" },
                ...departments.map((d) => ({ value: d, label: d })),
              ]}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setOnlyIdle((v) => !v);
              setPage(1);
            }}
            className={`h-9 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
              onlyIdle
                ? "border-amber-500/40 bg-amber-500/10 text-amber-700"
                : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            0 Sessions This Mo.
          </button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {paginatedMentors.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No mentors match the selected filter.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {paginatedMentors.map((mentor) => {
              const completed = mentor.completedMentees ?? 0;
              const pending = mentor.pendingMentees ?? 0;
              const overdue = mentor.overdueMentees ?? 0;
              const completionPct =
                mentor.activeMentees > 0
                  ? Math.round((completed / mentor.activeMentees) * 100)
                  : 0;
              const isIdle =
                mentor.activeMentees > 0 && mentor.sessionsThisMonth === 0;

              return (
                <Link
                  key={mentor.MentorSID}
                  href={`/admin/mentors/${mentor.MentorSID}`}
                  className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-[220px]">
                    <ProfileAvatar
                      name={mentor.MentorName}
                      src={mentor.profileImageUrl}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground truncate">
                        {mentor.MentorName}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {mentor.departmentName?.toUpperCase() || "GENERAL"}
                      </p>
                    </div>
                  </div>

                  {mentor.activeMentees > 0 ? (
                    <div className="flex-1 max-w-xs space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          {completed}/{mentor.activeMentees} mentored ·{" "}
                          {pending} pending
                          {overdue > 0 ? ` · ${overdue} overdue` : ""}
                        </span>
                        <span className="font-bold text-foreground">
                          {completionPct}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            completionPct >= 80
                              ? "bg-emerald-500"
                              : completionPct >= 40
                                ? "bg-amber-500"
                                : "bg-destructive"
                          }`}
                          style={{ width: `${completionPct}%` }}
                        />
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {mentor.activeMentees === 0 ? (
                      <Badge variant="outline">No mentees</Badge>
                    ) : overdue > 0 ? (
                      <Badge variant="destructive">{overdue} overdue</Badge>
                    ) : (
                      <Badge variant="secondary">
                        {mentor.activeMentees}{" "}
                        {mentor.activeMentees === 1 ? "mentee" : "mentees"}
                      </Badge>
                    )}
                    <Badge
                      variant={
                        mentor.sessionsThisMonth > 0
                          ? "success"
                          : isIdle
                            ? "warning"
                            : "outline"
                      }
                    >
                      {mentor.sessionsThisMonth}{" "}
                      {mentor.sessionsThisMonth === 1 ? "session" : "sessions"}{" "}
                      this mo.
                    </Badge>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        <PaginationBar
          currentPage={safePage}
          totalItems={filteredMentors.length}
          pageSize={pageSize}
          itemLabel="mentors"
          onPageChange={(nextPage) => setPage(nextPage)}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      </CardContent>
    </Card>
  );
}
