"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  Eye,
  Mail,
  MessageSquareWarning,
  Phone,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
  XCircle,
} from "lucide-react";
import { Card, CardContent } from "@/app/components/ui/card";
import { Input } from "@/app/components/ui/input";
import { Textarea } from "@/app/components/ui/textarea";
import { Label } from "@/app/components/ui/label";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/app/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/app/components/ui/alert-dialog";
import { EmptyState } from "@/app/components/EmptyState";
import { SuperAdminModal } from "@/app/super-admin/components/SuperAdminModal";
import { PaginationBar } from "@/app/components/PaginationBar";
import { trackedFetch } from "@/app/lib/trackedFetch";

export type RequestStatus = "PENDING" | "RESOLVED" | "DISMISSED";

export interface CancellationRequestRow {
  AuditSID: string;
  CreatedAt: string;
  Reason: string | null;
  Status: RequestStatus;
  RequestedByName: string | null;
  RequestedByEmail: string | null;
  ResolutionNote: string | null;
  CancelledSubscription: boolean;
  ResolvedAt: string | null;
  ResolvedByName: string | null;
  College: {
    CollegeSID: string;
    CollegeName: string;
    CollegeCode: string;
    Email: string | null;
    Phone: string | null;
    SubscriptionStatus: string;
    SubscriptionEndsAt: string | null;
    PlanName: string | null;
  } | null;
}

const STATUS_BADGE: Record<
  RequestStatus,
  { label: string; variant: "warning" | "success" | "secondary" }
> = {
  PENDING: { label: "Pending", variant: "warning" },
  RESOLVED: { label: "Resolved", variant: "success" },
  DISMISSED: { label: "Dismissed", variant: "secondary" },
};

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function CancellationRequestsClient({
  initialRequests,
}: {
  initialRequests: CancellationRequestRow[];
}) {
  const router = useRouter();
  const [requests, setRequests] =
    useState<CancellationRequestRow[]>(initialRequests);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | RequestStatus>("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busySid, setBusySid] = useState<string | null>(null);
  const [viewing, setViewing] = useState<CancellationRequestRow | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [sendEmail, setSendEmail] = useState(true);

  const openModal = (row: CancellationRequestRow) => {
    setViewing(row);
    setResolutionNote(row.ResolutionNote ?? "");
    setSendEmail(true);
  };

  const counts = useMemo(() => {
    const c = { total: requests.length, PENDING: 0, RESOLVED: 0, DISMISSED: 0 };
    for (const row of requests) c[row.Status] += 1;
    return c;
  }, [requests]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((row) => {
      if (statusFilter !== "ALL" && row.Status !== statusFilter) return false;
      if (!q) return true;
      return (
        (row.College?.CollegeName ?? "").toLowerCase().includes(q) ||
        (row.College?.CollegeCode ?? "").toLowerCase().includes(q) ||
        (row.RequestedByName ?? "").toLowerCase().includes(q) ||
        (row.RequestedByEmail ?? "").toLowerCase().includes(q) ||
        (row.Reason ?? "").toLowerCase().includes(q)
      );
    });
  }, [requests, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const handleAction = async (
    row: CancellationRequestRow,
    opts: {
      status: RequestStatus;
      cancelSubscription?: boolean;
      note?: string;
      notify?: boolean;
    }
  ) => {
    setBusySid(row.AuditSID);
    try {
      const res = await trackedFetch(
        `/api/super-admin/cancellation-requests/${row.AuditSID}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: opts.status,
            resolutionNote: opts.note ?? resolutionNote,
            cancelSubscription: Boolean(opts.cancelSubscription),
            sendEmail: opts.notify ?? sendEmail,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to update request");
        return;
      }

      const updatedRow: CancellationRequestRow = {
        ...row,
        Status: data.request.status,
        ResolutionNote: data.request.resolutionNote,
        CancelledSubscription: Boolean(data.request.cancelledSubscription),
        ResolvedAt: data.request.resolvedAt,
        ResolvedByName: data.request.resolvedByName,
        College: row.College
          ? {
              ...row.College,
              SubscriptionStatus:
                data.request.collegeSubscriptionStatus ??
                row.College.SubscriptionStatus,
            }
          : null,
      };

      setRequests((prev) =>
        prev.map((item) =>
          item.AuditSID === row.AuditSID ? updatedRow : item
        )
      );
      setViewing((prev) =>
        prev?.AuditSID === row.AuditSID ? updatedRow : prev
      );
      toast.success(data.message);
      router.refresh();
    } catch {
      toast.error("Network error while updating request");
    } finally {
      setBusySid(null);
    }
  };

  const handleDelete = async (sid: string) => {
    setBusySid(sid);
    try {
      const res = await trackedFetch(
        `/api/super-admin/cancellation-requests/${sid}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to delete request");
        return;
      }
      setRequests((prev) => prev.filter((item) => item.AuditSID !== sid));
      if (viewing?.AuditSID === sid) setViewing(null);
      toast.success("Cancellation request deleted");
      router.refresh();
    } catch {
      toast.error("Network error while deleting request");
    } finally {
      setBusySid(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Cancellation Requests
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review subscription cancellation requests submitted by College Admins
          from Settings.
        </p>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="hover:shadow-md transition-all">
          <CardContent className="p-5">
            <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
              Total Requests
            </h3>
            <p className="text-3xl font-bold text-foreground mt-1">
              {counts.total.toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-all">
          <CardContent className="p-5">
            <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
              Pending
            </h3>
            <p className="text-3xl font-bold text-foreground mt-1">
              {counts.PENDING.toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-all">
          <CardContent className="p-5">
            <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
              Resolved
            </h3>
            <p className="text-3xl font-bold text-foreground mt-1">
              {counts.RESOLVED.toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-all">
          <CardContent className="p-5">
            <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
              Dismissed
            </h3>
            <p className="text-3xl font-bold text-foreground mt-1">
              {counts.DISMISSED.toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by college, admin name, email, or reason..."
              className="pl-10 pr-9"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery("");
                  setPage(1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "PENDING", "RESOLVED", "DISMISSED"] as const).map(
              (status) => (
                <Button
                  key={status}
                  type="button"
                  size="sm"
                  variant={statusFilter === status ? "default" : "outline"}
                  onClick={() => {
                    setStatusFilter(status);
                    setPage(1);
                  }}
                >
                  {status === "ALL" ? "All" : STATUS_BADGE[status].label}
                </Button>
              )
            )}
          </div>
        </CardContent>
      </Card>

      {/* Empty State or Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<MessageSquareWarning className="size-8" />}
          title={
            searchQuery || statusFilter !== "ALL"
              ? "No matching cancellation requests"
              : "No cancellation requests"
          }
          description={
            searchQuery || statusFilter !== "ALL"
              ? "Try clearing your search or status filter."
              : "When a College Admin requests subscription cancellation from Settings, it will appear here."
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>College</TableHead>
                <TableHead>Requested By</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((row) => {
                const isBusy = busySid === row.AuditSID;
                return (
                  <TableRow key={row.AuditSID} className="hover:bg-muted/30">
                    <TableCell>
                      {row.College ? (
                        <div>
                          <div className="font-semibold text-foreground">
                            {row.College.CollegeName}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.College.CollegeCode} ·{" "}
                            {row.College.SubscriptionStatus}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          Deleted College
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium text-foreground">
                        {row.RequestedByName || "College Admin"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {row.RequestedByEmail || row.College?.Email || "—"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm text-foreground">
                        {row.College?.PlanName || "—"}
                      </div>
                      {row.College?.SubscriptionEndsAt && (
                        <div className="text-xs text-muted-foreground">
                          Ends {formatShortDate(row.College.SubscriptionEndsAt)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDate(row.CreatedAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE[row.Status].variant}>
                        {STATUS_BADGE[row.Status].label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isBusy}
                          title="View Details"
                          aria-label="View cancellation request"
                          onClick={() => openModal(row)}
                          className="size-8 text-muted-foreground hover:text-foreground"
                        >
                          <Eye className="size-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={isBusy}
                              title="Delete Request"
                              aria-label="Delete cancellation request"
                              className="size-8 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                Delete cancellation request?
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently remove the request log for{" "}
                                <span className="font-semibold text-foreground">
                                  {row.College?.CollegeName ?? "this college"}
                                </span>
                                . It will not change their subscription status.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDelete(row.AuditSID)}
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <div className="p-4 border-t border-border">
            <PaginationBar
              currentPage={currentPage}
              pageSize={pageSize}
              totalItems={filtered.length}
              itemLabel="requests"
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          </div>
        </Card>
      )}

      {/* View & Review Modal */}
      <SuperAdminModal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        maxWidthClass="max-w-2xl"
        title={viewing?.College?.CollegeName || "Cancellation Request"}
        badge={
          viewing ? (
            <Badge variant={STATUS_BADGE[viewing.Status].variant}>
              {STATUS_BADGE[viewing.Status].label}
            </Badge>
          ) : null
        }
        description={
          viewing?.College
            ? `${viewing.College.CollegeCode} · Current plan: ${viewing.College.PlanName || "—"} (${viewing.College.SubscriptionStatus})`
            : undefined
        }
        footer={
          viewing ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <Button
                type="button"
                variant="outline"
                onClick={() => setViewing(null)}
              >
                Close
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                {viewing.Status !== "PENDING" ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busySid === viewing.AuditSID}
                    onClick={() =>
                      void handleAction(viewing, {
                        status: "PENDING",
                        notify: false,
                      })
                    }
                    className="gap-1.5"
                  >
                    <RotateCcw className="size-4" />
                    Reopen
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busySid === viewing.AuditSID}
                      onClick={() =>
                        void handleAction(viewing, { status: "DISMISSED" })
                      }
                      className="gap-1.5"
                    >
                      <XCircle className="size-4" />
                      Dismiss
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busySid === viewing.AuditSID}
                      onClick={() =>
                        void handleAction(viewing, { status: "RESOLVED" })
                      }
                      className="gap-1.5"
                    >
                      <CheckCircle2 className="size-4" />
                      Mark Resolved
                    </Button>
                    {viewing.College &&
                      viewing.College.SubscriptionStatus !== "CANCELLED" && (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="destructive"
                              disabled={busySid === viewing.AuditSID}
                              className="gap-1.5"
                            >
                              <Ban className="size-4" />
                              Cancel Plan
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                Cancel subscription for{" "}
                                {viewing.College.CollegeName}?
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                This will deactivate the workspace, close active
                                subscription terms, retain data safely for 90
                                days, and mark this request as Resolved.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Back</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() =>
                                  void handleAction(viewing, {
                                    status: "RESOLVED",
                                    cancelSubscription: true,
                                  })
                                }
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              >
                                Confirm Cancellation
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      )}
                  </>
                )}
              </div>
            </div>
          ) : null
        }
      >
        {viewing && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <User className="size-3.5" />
                  Requested By
                </div>
                <div className="mt-1 font-semibold text-foreground">
                  {viewing.RequestedByName || "College Admin"}
                </div>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Calendar className="size-3.5" />
                  Submitted On
                </div>
                <div className="mt-1 font-medium text-foreground">
                  {formatDate(viewing.CreatedAt)}
                </div>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Mail className="size-3.5" />
                  Email
                </div>
                <div className="mt-1 break-all font-medium text-foreground">
                  {viewing.RequestedByEmail || viewing.College?.Email || "—"}
                </div>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Phone className="size-3.5" />
                  Phone
                </div>
                <div className="mt-1 font-medium text-foreground">
                  {viewing.College?.Phone || "—"}
                </div>
              </div>
            </div>

            {viewing.College && (
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Building2 className="size-4" />
                  <span>
                    Plan:{" "}
                    <strong className="text-foreground">
                      {viewing.College.PlanName || "—"}
                    </strong>{" "}
                    · Ends {formatShortDate(viewing.College.SubscriptionEndsAt)}
                  </span>
                </div>
                <Badge
                  variant={
                    viewing.College.SubscriptionStatus === "CANCELLED" ||
                    viewing.College.SubscriptionStatus === "SUSPENDED"
                      ? "destructive"
                      : "secondary"
                  }
                >
                  {viewing.College.SubscriptionStatus}
                </Badge>
              </div>
            )}

            <div className="rounded-xl border border-border/60 bg-muted/20 p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Reason Submitted by Admin
              </div>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                {viewing.Reason?.trim() || "No reason provided."}
              </p>
            </div>

            {viewing.Status === "PENDING" ? (
              <div className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <Label htmlFor="resolution-note">
                    Internal / Response Note (optional)
                  </Label>
                  <Textarea
                    id="resolution-note"
                    rows={3}
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="Add a note about the resolution or cancellation..."
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  Email the college admin when taking action
                </label>
              </div>
            ) : (
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3.5 space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Review Outcome
                </div>
                <p className="text-sm text-foreground">
                  {viewing.CancelledSubscription
                    ? "Subscription cancelled & request resolved"
                    : `Marked as ${STATUS_BADGE[viewing.Status].label}`}
                  {viewing.ResolvedByName
                    ? ` by ${viewing.ResolvedByName}`
                    : ""}
                  {viewing.ResolvedAt
                    ? ` on ${formatDate(viewing.ResolvedAt)}`
                    : ""}
                  .
                </p>
                {viewing.ResolutionNote && (
                  <p className="text-xs text-muted-foreground whitespace-pre-wrap pt-1">
                    Note: {viewing.ResolutionNote}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </SuperAdminModal>
    </div>
  );
}
