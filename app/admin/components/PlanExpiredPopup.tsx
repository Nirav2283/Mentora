"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Button } from "@/app/components/ui/button";

export interface ExpiredPlanInfo {
  isExpired: boolean;
  collegeName: string;
  planName: string | null;
  endsAt: string | null;
  status: string;
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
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

  const formattedDate = formatDate(info.endsAt);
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

  const description = isCancelled
    ? "Mentor and student sign-in is paused for this workspace. Renew or reactivate your plan to restore access."
    : isSuspended
      ? "Mentor and student sign-in is temporarily paused. Contact Mentora support or clear pending billing to restore access."
      : "Your active term has ended and mentor/student sign-in is paused. Renew your plan to restore full access.";

  return (
    <div
      className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-expired-modal-title"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium text-destructive">
                <span className="size-1.5 rounded-full bg-destructive" />
                {statusLabel}
              </div>
              <h2
                id="plan-expired-modal-title"
                className="text-lg font-semibold tracking-tight text-foreground"
              >
                {titleText}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>

          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>

          <dl className="mt-5 divide-y divide-border rounded-lg border border-border text-sm">
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
              <dt className="text-muted-foreground">Institution</dt>
              <dd className="truncate font-medium text-foreground">
                {info.collegeName}
              </dd>
            </div>
            {info.planName && (
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Last plan</dt>
                <dd className="font-medium text-foreground">{info.planName}</dd>
              </div>
            )}
            {formattedDate && (
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <dt className="text-muted-foreground">
                  {isCancelled ? "Term end date" : "Ended on"}
                </dt>
                <dd className="font-medium text-foreground">{formattedDate}</dd>
              </div>
            )}
          </dl>

          <p className="mt-4 text-xs text-muted-foreground">
            All student, mentor, and session records are preserved.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-3.5">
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
  );
}
