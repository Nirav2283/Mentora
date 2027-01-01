"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, Search, ShieldAlert, ScrollText } from "lucide-react";
import { Card, CardContent } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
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

export interface ActivityLogRow {
  auditSid: string;
  action: string;
  actorRole: string;
  actorName: string;
  actorEmail: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

interface ActivityLogClientProps {
  rows: ActivityLogRow[];
  actions: string[];
}

function formatActionLabel(action: string): string {
  return action
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getActionVariant(
  action: string
): "default" | "secondary" | "success" | "warning" | "destructive" | "outline" {
  const upper = action.toUpperCase();
  if (upper.includes("DELETE") || upper.includes("FAIL") || upper.includes("DENIED") || upper.includes("CLOSURE")) {
    return "destructive";
  }
  if (upper.includes("DEACTIVATE") || upper.includes("SUSPEND") || upper.includes("END")) {
    return "warning";
  }
  if (upper.includes("IMPORT") || upper.includes("CREATE") || upper.includes("PROMOTE") || upper.includes("APPROV") || upper.includes("ACTIVATE")) {
    return "success";
  }
  return "secondary";
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function summarizeMetadata(meta: Record<string, unknown> | null): string[] {
  if (!meta) return [];
  const items: string[] = [];
  for (const [k, v] of Object.entries(meta)) {
    if (v === null || v === undefined || v === "") continue;
    if (typeof v === "object") continue;
    items.push(`${k}: ${String(v).slice(0, 48)}`);
    if (items.length >= 4) break;
  }
  return items;
}

export default function ActivityLogClient({
  rows,
  actions,
}: ActivityLogClientProps) {
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const roles = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.actorRole))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (actionFilter !== "ALL" && r.action !== actionFilter) return false;
      if (roleFilter !== "ALL" && r.actorRole !== roleFilter) return false;
      if (q) {
        const metaText = r.metadata ? JSON.stringify(r.metadata) : "";
        const hay =
          `${r.action} ${r.actorName} ${r.actorEmail ?? ""} ${r.reason ?? ""} ${metaText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, actionFilter, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const hasFilters =
    search.trim() !== "" || actionFilter !== "ALL" || roleFilter !== "ALL";

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            College Activity Log
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Read-only audit trail of CSV imports, promotions, bulk actions,
            mentorship updates, exports, and security events inside your college.
          </p>
        </div>
        <Badge variant="secondary" className="w-fit gap-1.5 px-3 py-1.5 text-xs">
          <ShieldAlert className="size-3.5" />
          Sensitive fields automatically redacted
        </Badge>
      </div>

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
              placeholder="Search action, user, reason, or details..."
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 lg:w-[400px]">
            <ThemedSelect
              ariaLabel="Filter by action"
              value={actionFilter}
              onChange={(v) => {
                setActionFilter(v);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "All Actions" },
                ...actions.map((a) => ({
                  value: a,
                  label: formatActionLabel(a),
                })),
              ]}
            />
            <ThemedSelect
              ariaLabel="Filter by role"
              value={roleFilter}
              onChange={(v) => {
                setRoleFilter(v);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "All Roles" },
                ...roles.map((role) => ({ value: role, label: role })),
              ]}
            />
          </div>
          {hasFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setActionFilter("ALL");
                setRoleFilter("ALL");
                setPage(1);
              }}
              className="gap-1.5 shrink-0"
            >
              <RotateCcw className="size-3.5" />
              Reset
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Log Table */}
      <Card>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="size-6" />}
            title={
              rows.length === 0
                ? "No activity recorded yet"
                : "No matching audit entries"
            }
            description={
              rows.length === 0
                ? "Events such as CSV imports, batch promotions, bulk student changes, and exports will appear here."
                : "Try adjusting your search or filter selections."
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-44">Timestamp</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((row) => {
                const chips = summarizeMetadata(row.metadata);
                return (
                  <TableRow key={row.auditSid}>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatTimestamp(row.createdAt)}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-semibold text-foreground">
                        {row.actorName}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                          {row.actorRole}
                        </Badge>
                        {row.actorEmail ? (
                          <span className="text-[11px] text-muted-foreground truncate max-w-[180px]">
                            {row.actorEmail}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getActionVariant(row.action)}>
                        {formatActionLabel(row.action)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {row.reason ? (
                        <p className="text-xs text-foreground font-medium">
                          {row.reason}
                        </p>
                      ) : null}
                      {chips.length > 0 ? (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {chips.map((chip) => (
                            <span
                              key={chip}
                              className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground"
                            >
                              {chip}
                            </span>
                          ))}
                        </div>
                      ) : !row.reason ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <PaginationBar
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={pageSize}
          itemLabel="events"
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
