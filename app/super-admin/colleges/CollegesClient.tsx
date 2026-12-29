"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  GraduationCap,
  Loader2,
  PauseCircle,
  Search,
  Users,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/app/components/ui/card";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { Textarea } from "@/app/components/ui/textarea";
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
import { SuperAdminModal } from "@/app/super-admin/components/SuperAdminModal";
import { trackedFetch } from "@/app/lib/trackedFetch";

export interface CollegeRow {
  CollegeSID: string;
  CollegeName: string;
  ShortName: string | null;
  CollegeCode: string;
  InstitutionType: string | null;
  Website: string | null;
  Email: string | null;
  Phone: string | null;
  Address: string | null;
  AddressLine1: string | null;
  AddressLine2: string | null;
  City: string | null;
  State: string | null;
  PinCode: string | null;
  Country: string | null;
  CreatedAt: string;
  IsActive: boolean;
  SubscriptionStatus: string;
  SubscriptionEndsAt: string | null;
  instituteCount: number;
  departmentCount: number;
  studentCount: number;
  mentorCount: number;
  selectedPlan: {
    planName: string;
    billingCycle: string | null;
    status: string;
    startsAt: string | null;
    endsAt: string | null;
    priceInr: number | null;
    invoiceNumber: string | null;
    limits: {
      maxInstitutes: number;
      maxDepartments: number;
      maxStudents: number;
      maxMentors: number;
    } | null;
    features: string[];
  } | null;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function fmtLimit(val: number): string {
  return val === -1 ? "Unlimited" : val.toLocaleString("en-IN");
}

type StatusAction = "SUSPEND" | "CANCEL" | "REACTIVATE";

function getBadgeProps(college: CollegeRow): {
  label: string;
  variant: "success" | "warning" | "destructive" | "secondary";
} {
  const st = (college.SubscriptionStatus || "").toUpperCase();
  if (st === "CANCELLED") return { label: "Cancelled", variant: "destructive" };
  if (st === "SUSPENDED") return { label: "Suspended", variant: "destructive" };
  if (st === "EXPIRED") return { label: "Expired", variant: "warning" };
  if (!college.IsActive) return { label: "Inactive", variant: "warning" };
  if (st === "TRIAL") return { label: "Trial", variant: "secondary" };
  return { label: "Active", variant: "success" };
}

export function CollegesClient({
  initialColleges,
}: {
  initialColleges: CollegeRow[];
}) {
  const router = useRouter();
  const [colleges, setColleges] = useState<CollegeRow[]>(initialColleges);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [viewingCollege, setViewingCollege] = useState<CollegeRow | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    college: CollegeRow;
    action: StatusAction;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return colleges;
    return colleges.filter(
      (c) =>
        c.CollegeName.toLowerCase().includes(q) ||
        c.CollegeCode.toLowerCase().includes(q) ||
        (c.selectedPlan?.planName || "").toLowerCase().includes(q) ||
        (c.Email || "").toLowerCase().includes(q) ||
        (c.City || "").toLowerCase().includes(q) ||
        c.SubscriptionStatus.toLowerCase().includes(q)
    );
  }, [colleges, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const openActionModal = (college: CollegeRow, action: StatusAction) => {
    setPendingAction({ college, action });
    setReason(
      action === "SUSPEND"
        ? "Pending subscription payment."
        : action === "CANCEL"
          ? "Subscription cancelled upon university request."
          : "Payment received / reactivated by Super Admin."
    );
    setSendEmail(true);
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAction) return;
    setSubmitting(true);
    try {
      const res = await trackedFetch(
        `/api/super-admin/colleges/${pendingAction.college.CollegeSID}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: pendingAction.action,
            reason: reason.trim() || undefined,
            sendEmail,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to update college status");
        return;
      }
      setColleges((prev) =>
        prev.map((c) =>
          c.CollegeSID === pendingAction.college.CollegeSID
            ? {
              ...c,
              IsActive: data.college?.IsActive ?? c.IsActive,
              SubscriptionStatus:
                data.college?.SubscriptionStatus ?? c.SubscriptionStatus,
            }
            : c
        )
      );
      toast.success(data.message || "College status updated");
      setPendingAction(null);
      router.refresh();
    } catch {
      toast.error("Failed to update college status. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-black tracking-tight text-foreground">
          College Management
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          View all registered colleges, suspend for non-payment, cancel subscriptions, or reactivate access.
        </p>
      </div>

      {/* Search Bar */}
      <Card>
        <CardContent className="p-4 flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              className="pl-10 pr-9"
              placeholder="Search by college name, code, or plan status..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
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
        </CardContent>
      </Card>

      {/* Colleges Table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Building2 className="size-8" />}
            title={
              searchQuery ? "No matching colleges found" : "No colleges registered yet"
            }
            description={
              searchQuery
                ? `No colleges matched "${searchQuery}".`
                : "Registered colleges will appear here automatically."
            }
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Code</TableHead>
                  <TableHead>College</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Students</TableHead>
                  <TableHead>Mentors</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((college) => {
                  const badge = getBadgeProps(college);
                  const isBlocked =
                    !college.IsActive ||
                    ["SUSPENDED", "CANCELLED", "EXPIRED"].includes(
                      (college.SubscriptionStatus || "").toUpperCase()
                    );

                  return (
                    <TableRow key={college.CollegeSID} className="group">
                      <TableCell>
                        <Badge variant="outline" className="font-bold">
                          {college.CollegeCode}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-bold text-foreground">
                          {college.CollegeName}
                        </div>
                      </TableCell>
                      <TableCell>
                        {college.selectedPlan ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <div className="text-sm font-medium text-foreground">
                              {college.selectedPlan.planName}
                            </div>


                            {college.selectedPlan.billingCycle && (
                              <span className="text-[12px] text-muted-foreground">
                                ({college.selectedPlan.billingCycle})
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">No Plan</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="inline-flex items-center gap-1.5 text-sm font-semibold">
                          <GraduationCap className="size-4 text-muted-foreground" />
                          {college.studentCount.toLocaleString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="inline-flex items-center gap-1.5 text-sm font-semibold">
                          <Users className="size-4 text-muted-foreground" />
                          {college.mentorCount.toLocaleString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setViewingCollege(college)}
                            title="View Details"
                            aria-label={`View ${college.CollegeName}`}
                            className="size-8 text-muted-foreground hover:text-foreground"
                          >
                            <Eye className="size-4" />
                          </Button>
                          {isBlocked ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openActionModal(college, "REACTIVATE")}
                              title="Reactivate College"
                              aria-label={`Reactivate ${college.CollegeName}`}
                              className="size-8 text-emerald-700 hover:text-emerald-800"
                            >
                              <CheckCircle2 className="size-4" />
                            </Button>
                          ) : (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => openActionModal(college, "SUSPEND")}
                                title="Suspend (Non-Payment)"
                                aria-label={`Suspend ${college.CollegeName}`}
                                className="size-8 text-amber-600 hover:text-amber-700"
                              >
                                <PauseCircle className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => openActionModal(college, "CANCEL")}
                                title="Cancel Subscription"
                                aria-label={`Cancel subscription for ${college.CollegeName}`}
                                className="size-8 text-muted-foreground hover:text-destructive"
                              >
                                <Ban className="size-4" />
                              </Button>
                            </>
                          )}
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
                itemLabel="colleges"
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </div>
          </>
        )}
      </Card>

      {/* View College Full Details Modal */}
      <SuperAdminModal
        open={Boolean(viewingCollege)}
        onClose={() => setViewingCollege(null)}
        maxWidthClass="max-w-2xl"
        title={viewingCollege?.CollegeName || "College Details"}
        description={
          viewingCollege
            ? `${viewingCollege.CollegeCode}${viewingCollege.InstitutionType ? ` · ${viewingCollege.InstitutionType}` : ""}`
            : undefined
        }
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() => setViewingCollege(null)}
          >
            Close
          </Button>
        }
      >
        {viewingCollege && (
          <div className="space-y-5 text-sm">
            {/* Usage Summary */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Institutes
                </p>
                <p className="text-lg font-bold text-foreground">
                  {viewingCollege.instituteCount.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Departments
                </p>
                <p className="text-lg font-bold text-foreground">
                  {viewingCollege.departmentCount.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Students
                </p>
                <p className="text-lg font-bold text-foreground">
                  {viewingCollege.studentCount.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Mentors
                </p>
                <p className="text-lg font-bold text-foreground">
                  {viewingCollege.mentorCount.toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            {/* Selected Plan Details */}
            <div className="rounded-xl border border-border p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Selected Plan & Subscription
                </h3>
                <Badge variant={getBadgeProps(viewingCollege).variant}>
                  {getBadgeProps(viewingCollege).label}
                </Badge>
              </div>

              {viewingCollege.selectedPlan ? (
                <>
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-xs text-muted-foreground">Plan</dt>
                      <dd className="font-semibold text-foreground">
                        {viewingCollege.selectedPlan.planName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Billing Cycle</dt>
                      <dd className="font-semibold text-foreground">
                        {viewingCollege.selectedPlan.billingCycle || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Price</dt>
                      <dd className="font-semibold text-foreground">
                        {viewingCollege.selectedPlan.priceInr !== null
                          ? `₹${viewingCollege.selectedPlan.priceInr.toLocaleString("en-IN")}`
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Term Start</dt>
                      <dd className="font-medium text-foreground">
                        {fmtDate(viewingCollege.selectedPlan.startsAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Term End</dt>
                      <dd className="font-medium text-foreground">
                        {fmtDate(viewingCollege.selectedPlan.endsAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Invoice No.</dt>
                      <dd className="font-mono text-xs font-semibold text-foreground">
                        {viewingCollege.selectedPlan.invoiceNumber || "—"}
                      </dd>
                    </div>
                  </dl>

                  {viewingCollege.selectedPlan.limits && (
                    <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 text-xs sm:grid-cols-4">
                      <div className="space-y-0.5">
                        <p className="text-muted-foreground">Max Institutes</p>
                        <p className="text-sm font-bold text-foreground">
                          {fmtLimit(viewingCollege.selectedPlan.limits.maxInstitutes)}
                        </p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-muted-foreground">Max Depts</p>
                        <p className="text-sm font-bold text-foreground">
                          {fmtLimit(viewingCollege.selectedPlan.limits.maxDepartments)}
                        </p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-muted-foreground">Max Students</p>
                        <p className="text-sm font-bold text-foreground">
                          {fmtLimit(viewingCollege.selectedPlan.limits.maxStudents)}
                        </p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-muted-foreground">Max Mentors</p>
                        <p className="text-sm font-bold text-foreground">
                          {fmtLimit(viewingCollege.selectedPlan.limits.maxMentors)}
                        </p>
                      </div>
                    </div>
                  )}

                  {viewingCollege.selectedPlan.features.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Included Modules ({viewingCollege.selectedPlan.features.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {viewingCollege.selectedPlan.features.map((label) => (
                          <span
                            key={label}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/30 px-2 py-0.5 text-[11px] font-medium text-foreground"
                          >
                            <Check className="size-3 text-emerald-600" />
                            {label}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No subscription plan assigned to this college yet.
                </p>
              )}
            </div>

            {/* Institution Information */}
            <div className="rounded-xl border border-border p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Institution Details
              </h3>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Short Name</dt>
                  <dd className="font-medium text-foreground">
                    {viewingCollege.ShortName || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Institution Type</dt>
                  <dd className="font-medium text-foreground">
                    {viewingCollege.InstitutionType || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Official Email</dt>
                  <dd className="font-medium text-foreground">
                    {viewingCollege.Email || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Phone</dt>
                  <dd className="font-medium text-foreground">
                    {viewingCollege.Phone || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Website</dt>
                  <dd className="font-medium text-foreground break-all">
                    {viewingCollege.Website ? (
                      <a
                        href={viewingCollege.Website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        {viewingCollege.Website}
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Registered On</dt>
                  <dd className="font-medium text-foreground">
                    {fmtDate(viewingCollege.CreatedAt)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Address */}
            <div className="rounded-xl border border-border p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Campus Address
              </h3>
              {viewingCollege.AddressLine1 || viewingCollege.City || viewingCollege.State ? (
                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  {viewingCollege.AddressLine1 && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted-foreground">Address Line 1</dt>
                      <dd className="font-medium text-foreground">
                        {viewingCollege.AddressLine1}
                      </dd>
                    </div>
                  )}
                  {viewingCollege.AddressLine2 && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted-foreground">Address Line 2</dt>
                      <dd className="font-medium text-foreground">
                        {viewingCollege.AddressLine2}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-muted-foreground">City</dt>
                    <dd className="font-medium text-foreground">
                      {viewingCollege.City || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">State</dt>
                    <dd className="font-medium text-foreground">
                      {viewingCollege.State || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">PIN Code</dt>
                    <dd className="font-medium text-foreground">
                      {viewingCollege.PinCode || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Country</dt>
                    <dd className="font-medium text-foreground">
                      {viewingCollege.Country || "India"}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-foreground">
                  {viewingCollege.Address || "—"}
                </p>
              )}
            </div>
          </div>
        )}
      </SuperAdminModal>

      {/* Suspend / Cancel / Reactivate Modal */}
      <SuperAdminModal
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        busy={submitting}
        maxWidthClass="max-w-lg"
        title={
          pendingAction?.action === "SUSPEND"
            ? "Suspend College Workspace"
            : pendingAction?.action === "CANCEL"
              ? "Cancel College Subscription"
              : "Reactivate College Workspace"
        }
        description={pendingAction?.college.CollegeName}
        onSubmit={handleConfirmAction}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setPendingAction(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              variant={
                pendingAction?.action === "REACTIVATE" ? "default" : "destructive"
              }
              className="gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Updating...
                </>
              ) : pendingAction?.action === "SUSPEND" ? (
                "Suspend College"
              ) : pendingAction?.action === "CANCEL" ? (
                "Cancel Plan"
              ) : (
                "Reactivate College"
              )}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground leading-relaxed">
            {pendingAction?.action === "SUSPEND"
              ? "Mentors and students will be blocked from accessing the portal until reactivated. The College Admin can still view Plan & Billing. All data stays intact."
              : pendingAction?.action === "CANCEL"
                ? "The active subscription term will be closed immediately and mentor/student access paused. Data is retained safely for 90 days before cleanup eligibility."
                : "Mentors, students, and admins will immediately regain normal access to their workspace."}
          </p>

          <div className="space-y-1.5">
            <Label>Reason (logged in audit history)</Label>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter reason..."
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border/70 bg-muted/20 p-3 text-xs font-medium">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="size-4 accent-primary"
            />
            <span>Send email notification to the college&apos;s official email</span>
          </label>
        </div>
      </SuperAdminModal>
    </div>
  );
}
