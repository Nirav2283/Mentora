"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Calendar,
  ChevronRight,
  Mail,
  Megaphone,
  RotateCcw,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { sanitizeEmailHtml } from "@/app/lib/sanitizeHtml";
import { Card, CardContent } from "@/app/components/ui/card";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { ThemedSelect } from "@/app/components/ui/themed-select";
import { EmptyState } from "@/app/components/EmptyState";
import { PaginationBar } from "@/app/components/PaginationBar";

export interface StudentAnnouncementRow {
  outboxSid: string;
  source: "MENTOR" | "ADMIN";
  senderName: string;
  replyTo: string | null;
  department: string | null;
  collegeName: string;
  category: string;
  subject: string;
  bodyHtml: string | null;
  sentAtIso: string;
}

function formatDateTime(iso: string): string {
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

function formatCategory(cat: string): string {
  return cat
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function StudentAnnouncementsClient({
  announcements,
}: {
  announcements: StudentAnnouncementRow[];
}) {
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<StudentAnnouncementRow | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      if (sourceFilter !== "ALL" && a.source !== sourceFilter) return false;
      if (q) {
        const hay = `${a.subject} ${a.senderName} ${a.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [announcements, search, sourceFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const hasFilters = search.trim() !== "" || sourceFilter !== "ALL";

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="space-y-1">
        <h1 className="text-foreground text-3xl font-bold tracking-tight">
          Announcements
        </h1>
        <p className="text-sm text-muted-foreground">
          Click any announcement to view the full message sent by your mentor or college admin.
        </p>
      </div>

      {announcements.length > 0 && (
        <Card>
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by subject or sender..."
                className="pl-9"
              />
            </div>
            <div className="w-full sm:w-48">
              <ThemedSelect
                ariaLabel="Filter by sender"
                value={sourceFilter}
                onChange={(v) => {
                  setSourceFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "ALL", label: "All Senders" },
                  { value: "MENTOR", label: "From Mentor" },
                  { value: "ADMIN", label: "From College Admin" },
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
                  setSourceFilter("ALL");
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
      )}

      <Card>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="size-6" />}
            title={
              announcements.length === 0
                ? "No announcements yet"
                : "No matching announcements"
            }
            description={
              announcements.length === 0
                ? "Notices, exam reminders, and meeting updates from your mentor or college admin will appear here."
                : "Try adjusting your search or sender filter."
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {paginated.map((item) => (
              <button
                key={item.outboxSid}
                type="button"
                onClick={() => setSelected(item)}
                className="w-full text-left p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/50 transition-colors cursor-pointer group focus:outline-none focus:bg-muted/50"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${
                      item.source === "MENTOR"
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-foreground"
                    }`}
                  >
                    {item.source === "MENTOR" ? (
                      <UserCheck className="size-5" />
                    ) : (
                      <Building2 className="size-5" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={item.source === "MENTOR" ? "default" : "secondary"}
                        className="text-[10px]"
                      >
                        {item.source === "MENTOR" ? "Mentor" : "College Admin"}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {formatCategory(item.category)}
                      </Badge>
                    </div>
                    <h3 className="text-sm sm:text-base font-semibold text-foreground break-words group-hover:text-primary transition-colors">
                      {item.subject}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      From{" "}
                      <span className="font-medium text-foreground">
                        {item.senderName}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground whitespace-nowrap shrink-0 pl-13 sm:pl-0">
                  <span>{formatDateTime(item.sentAtIso)}</span>
                  <ChevronRight className="size-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>
            ))}
          </div>
        )}
        <PaginationBar
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={pageSize}
          itemLabel="announcements"
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(1);
          }}
        />
      </Card>

      {/* Unified Geist Announcement Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="announcement-modal-title"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-border bg-background shadow-2xl overflow-hidden"
            style={{
              fontFamily:
                "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-border bg-card px-6 py-4">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      selected.source === "MENTOR" ? "default" : "secondary"
                    }
                    className="text-[10px]"
                  >
                    {selected.source === "MENTOR" ? "Mentor" : "College Admin"}
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    {formatCategory(selected.category)}
                  </Badge>
                </div>
                <h2
                  id="announcement-modal-title"
                  className="text-lg font-bold text-foreground leading-snug break-words"
                >
                  {selected.subject}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer shrink-0"
                aria-label="Close announcement"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Metadata Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border bg-muted/40 p-4 text-xs">
                <div className="flex items-start gap-2.5">
                  {selected.source === "MENTOR" ? (
                    <UserCheck className="size-4 text-primary shrink-0 mt-0.5" />
                  ) : (
                    <Building2 className="size-4 text-primary shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      From
                    </p>
                    <p className="font-semibold text-foreground truncate">
                      {selected.senderName}
                    </p>
                    <p className="text-muted-foreground truncate">
                      {selected.department
                        ? `${selected.department} · ${selected.collegeName}`
                        : selected.collegeName}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="size-3.5 shrink-0" />
                    <span className="font-medium text-foreground">
                      {formatDateTime(selected.sentAtIso)}
                    </span>
                  </div>
                  {selected.replyTo && (
                    <a
                      href={`mailto:${selected.replyTo}?subject=${encodeURIComponent(
                        `Re: ${selected.subject}`
                      )}`}
                      className="flex items-center gap-2 text-primary hover:underline truncate"
                    >
                      <Mail className="size-3.5 shrink-0" />
                      <span className="truncate">{selected.replyTo}</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Full Email Body */}
              {selected.bodyHtml ? (
                <div
                  className="rounded-xl border border-border bg-card p-5 text-sm text-foreground leading-relaxed [&_p]:mb-3 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_li]:mb-1 [&_a]:text-primary [&_a]:underline [&_strong]:font-semibold break-words"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeEmailHtml(selected.bodyHtml),
                  }}
                />
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center space-y-1.5">
                  <Mail className="size-5 text-muted-foreground mx-auto" />
                  <p className="text-sm font-medium text-foreground">
                    Message body not archived
                  </p>
                  <p className="text-xs text-muted-foreground">
                    This older announcement was sent before full message archiving was enabled. Please check your email inbox for the complete message.
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-border bg-card px-6 py-3.5">
              {selected.replyTo ? (
                <a
                  href={`mailto:${selected.replyTo}?subject=${encodeURIComponent(
                    `Re: ${selected.subject}`
                  )}`}
                >
                  <Button variant="outline" size="sm" className="gap-1.5">
                    <Mail className="size-4" />
                    Reply via Email
                  </Button>
                </a>
              ) : (
                <span />
              )}
              <Button size="sm" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
