"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Button } from "@/app/components/ui/button";

export interface ExpiredPlanInfo {
  isExpired: boolean;
  collegeName: string;
  collegeCode?: string | null;
  planName: string | null;
  billingCycle?: string | null;
  startsAt?: string | null;
  endsAt: string | null;
  invoiceNumber?: string | null;
  amountInr?: number | null;
  status: string;
  counts?: {
    students: number;
    mentors: number;
    departments: number;
  };
}

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getRelativeDaysLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const end = new Date(iso);
  if (Number.isNaN(end.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endDay = new Date(end);
  endDay.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - endDay.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return null;
  return diffDays === 1 ? "1 day ago" : `${diffDays} days ago`;
}

export function PlanExpiredPopup({
  sessionSid,
  info,
}: {
  sessionSid: string | null;
  info: ExpiredPlanInfo;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!info.isExpired || !sessionSid) return;
    const storageKey = `mentora_expired_popup_${sessionSid}`;
    try {
      if (window.sessionStorage.getItem(storageKey)) return;
      window.sessionStorage.setItem(storageKey, "1");
      setOpen(true);
    } catch {
      setOpen(true);
    }
  }, [info.isExpired, sessionSid]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!open) return null;

  const startDate = formatDate(info.startsAt);
  const endDate = formatDate(info.endsAt);
  const elapsedLabel = getRelativeDaysLabel(info.endsAt);

  const statusUpper = (info.status || "EXPIRED").toUpperCase();
  const isCancelled = statusUpper === "CANCELLED";
  const isSuspended = statusUpper === "SUSPENDED";

  const titleText = isCancelled
    ? "Subscription cancelled"
    : isSuspended
      ? "Workspace suspended"
      : "Subscription expired";

  const statusLabel = isCancelled
    ? "Cancelled"
    : isSuspended
      ? "Suspended"
      : "Expired";

  const statusDotClass =
    isCancelled || isSuspended ? "bg-destructive" : "bg-primary";
  const statusTextClass =
    isCancelled || isSuspended ? "text-destructive" : "text-foreground";
  const accentBarClass =
    isCancelled || isSuspended ? "bg-destructive" : "bg-primary";

  const description = isCancelled
    ? "This institution's plan has been cancelled. Renew or reactivate a subscription to restore mentor and student access."
    : isSuspended
      ? "Access to this workspace is temporarily suspended. Resolve pending billing or contact Mentora support to restore access."
      : "Your subscription term has ended. Renew your plan to restore mentor and student access and re-enable restricted modules.";

  return (
    <div
      className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-expired-modal-title"
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle Mentora Theme Top Accent */}
        <div className={`h-1 w-full ${accentBarClass}`} />

        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-border">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div
                className={`inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider ${statusTextClass}`}
              >
                <span className={`size-2 rounded-full ${statusDotClass}`} />
                {statusLabel}
                {elapsedLabel ? (
                  <span className="font-normal normal-case tracking-normal text-muted-foreground">
                    · Ended {elapsedLabel}
                  </span>
                ) : null}
              </div>
              <h2
                id="plan-expired-modal-title"
                className="text-xl font-semibold tracking-tight text-foreground"
              >
                {titleText}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>

        {/* Body */}
        <div className="max-h-[65vh] overflow-y-auto px-6 py-5 space-y-5 text-sm">
          {/* Subscription Summary Table */}
          <dl className="divide-y divide-border rounded-xl border border-border bg-background text-sm">
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-muted-foreground">Institution</dt>
              <dd className="text-right font-medium text-foreground">
                {info.collegeName}
                {info.collegeCode ? (
                  <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                    ({info.collegeCode})
                  </span>
                ) : null}
              </dd>
            </div>
            {info.planName && (
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Last plan</dt>
                <dd className="text-right font-medium text-foreground">
                  {info.planName}
                  {info.billingCycle ? (
                    <span className="ml-1.5 text-xs text-muted-foreground">
                      · {info.billingCycle}
                    </span>
                  ) : null}
                </dd>
              </div>
            )}
            {(startDate || endDate) && (
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">
                  {startDate && endDate ? "Term period" : "Ended on"}
                </dt>
                <dd className="text-right font-medium text-foreground">
                  {startDate && endDate ? `${startDate} – ${endDate}` : endDate || startDate}
                </dd>
              </div>
            )}
            {info.invoiceNumber && (
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Last invoice</dt>
                <dd className="text-right font-mono text-xs font-medium text-foreground">
                  {info.invoiceNumber}
                  {info.amountInr !== null && info.amountInr !== undefined ? (
                    <span className="ml-2 font-sans text-sm text-foreground">
                      ₹{info.amountInr.toLocaleString("en-IN")}
                    </span>
                  ) : null}
                </dd>
              </div>
            )}
          </dl>

          {/* Preserved Workspace Data */}
          {info.counts && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Preserved workspace records
              </p>
              <div className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-muted/30 py-3 text-center">
                <div>
                  <p className="text-base font-bold text-foreground">
                    {info.counts.students.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Students</p>
                </div>
                <div>
                  <p className="text-base font-bold text-foreground">
                    {info.counts.mentors.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Mentors</p>
                </div>
                <div>
                  <p className="text-base font-bold text-foreground">
                    {info.counts.departments.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Departments</p>
                </div>
              </div>
            </div>
          )}

          {/* Impact List */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Current workspace impact
            </p>
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
              <li>Mentor and student portals are paused until reactivation.</li>
              <li>Adding new records and plan-gated modules are temporarily locked.</li>
              <li>
                Admin billing and settings remain accessible; all data stays retained safely.
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-border bg-muted/20 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-muted-foreground">
            Need help? Contact Mentora billing support.
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
            >
              Dismiss
            </Button>
            <Link href="/admin/subscription" onClick={() => setOpen(false)}>
              <Button type="button" size="sm">
                {isCancelled || isSuspended ? "View billing" : "Renew plan"}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
