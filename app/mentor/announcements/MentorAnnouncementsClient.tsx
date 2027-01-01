"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Bold,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Eye,
  GraduationCap,
  History,
  Italic,
  List,
  Loader2,
  Megaphone,
  RotateCcw,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { Badge } from "@/app/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/app/components/ui/table";
import { EmptyState } from "@/app/components/EmptyState";
import { PaginationBar } from "@/app/components/PaginationBar";
import { sanitizeEmailHtml } from "@/app/lib/sanitizeHtml";
import { trackedFetch } from "@/app/lib/trackedFetch";

interface MenteeOption {
  sid: string;
  name: string;
  email: string;
  enrollmentNo: string;
  currentSem: number | null;
  departmentName: string;
}

interface HistoryRow {
  outboxSid: string;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  category: string;
  status: string;
  lastError: string | null;
  sentAt: string;
}

type CategoryId = "EXAM_REMINDER" | "MEETING_NOTICE" | "STUDY_LINK" | "GENERAL";

const TEMPLATES: Array<{
  id: CategoryId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  subject: string;
  body: string;
}> = [
    {
      id: "EXAM_REMINDER",
      label: "Exam Reminder",
      icon: GraduationCap,
      subject: "Upcoming Exam Reminder — {Department}",
      body: `<p>Dear <strong>{Name}</strong>,</p><p>This is a quick reminder regarding your upcoming exams this week. Please make sure you:</p><ul><li>Review all syllabus units and past question papers</li><li>Carry your college ID card and hall ticket</li><li>Reach the examination hall at least 15 minutes early</li></ul><p>If you are facing difficulty in any subject, reply to this email or meet me before the exam.</p><p>Best wishes,<br/><strong>{MentorName}</strong><br/>{CollegeName}</p>`,
    },
    {
      id: "MEETING_NOTICE",
      label: "Meeting Notice",
      icon: CalendarClock,
      subject: "Scheduled Mentoring Session Notice",
      body: `<p>Dear <strong>{Name}</strong>,</p><p>We have a mentoring check-in scheduled soon. Please come prepared to discuss:</p><ul><li>Current semester attendance and progress</li><li>Any academic or personal challenges</li><li>Your goals for the next few weeks</li></ul><p>Please let me know in advance if you need to reschedule.</p><p>Regards,<br/><strong>{MentorName}</strong><br/>{CollegeName}</p>`,
    },
    {
      id: "STUDY_LINK",
      label: "Study Resources",
      icon: BookOpen,
      subject: "Helpful Study Resources for {Department}",
      body: `<p>Dear <strong>{Name}</strong>,</p><p>I'm sharing a few useful study resources to help with your preparation this semester:</p><ul><li>Lecture Notes / Drive Link: <em>(paste your link here)</em></li><li>Practice Questions: <em>(paste your link here)</em></li></ul><p>Feel free to reach out if you have any doubts.</p><p>Best regards,<br/><strong>{MentorName}</strong><br/>{CollegeName}</p>`,
    },
    {
      id: "GENERAL",
      label: "Blank",
      icon: Megaphone,
      subject: "Announcement from {MentorName}",
      body: `<p>Dear <strong>{Name}</strong>,</p><p>Write your announcement here.</p><p>Regards,<br/><strong>{MentorName}</strong><br/>{CollegeName}</p>`,
    },
  ];

const VARIABLES = [
  "{Name}",
  "{EnrollmentNo}",
  "{Department}",
  "{MentorName}",
  "{CollegeName}",
];

const CATEGORY_LABEL: Record<string, string> = {
  EXAM_REMINDER: "Exam Reminder",
  MEETING_NOTICE: "Meeting Notice",
  STUDY_LINK: "Study Resources",
  GENERAL: "Announcement",
};

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MentorAnnouncementsClient() {
  const [tab, setTab] = useState<"compose" | "history">("compose");
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<MenteeOption[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [mentorName, setMentorName] = useState("Mentor");
  const [collegeName, setCollegeName] = useState("College");

  const [recipientMode, setRecipientMode] = useState<"SELECTED" | "ALL">(
    "SELECTED"
  );
  const [selectedSids, setSelectedSids] = useState<string[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [category, setCategory] = useState<CategoryId>("EXAM_REMINDER");
  const [subject, setSubject] = useState(TEMPLATES[0].subject);
  const [bodyHtml, setBodyHtml] = useState(TEMPLATES[0].body);
  const [previewMode, setPreviewMode] = useState(false);
  const [sending, setSending] = useState(false);

  const [historySearch, setHistorySearch] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await trackedFetch("/api/mentor/announcements");
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to load mentees");
        return;
      }
      setStudents(data.students || []);
      setHistory(data.history || []);
      setMentorName(data.mentorName || "Mentor");
      setCollegeName(data.collegeName || "College");
    } catch {
      toast.error("Network error while loading mentees");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  useEffect(() => {
    if (
      editorRef.current &&
      !previewMode &&
      editorRef.current.innerHTML !== bodyHtml
    ) {
      editorRef.current.innerHTML = bodyHtml;
    }
  }, [bodyHtml, previewMode, tab]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.enrollmentNo.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.departmentName.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const activeTargetSids =
    recipientMode === "ALL" ? students.map((s) => s.sid) : selectedSids;

  const selectedStudents = useMemo(
    () => students.filter((s) => selectedSids.includes(s.sid)),
    [students, selectedSids]
  );

  const toggleStudent = (sid: string) => {
    setSelectedSids((prev) =>
      prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
    );
  };

  const toggleAllVisible = () => {
    const visibleIds = filteredStudents.map((s) => s.sid);
    const allVisibleChecked =
      visibleIds.length > 0 &&
      visibleIds.every((id) => selectedSids.includes(id));
    if (allVisibleChecked) {
      setSelectedSids((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedSids((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const applyTemplate = (tpl: (typeof TEMPLATES)[number]) => {
    setCategory(tpl.id);
    setSubject(tpl.subject);
    setBodyHtml(tpl.body);
    setPreviewMode(false);
    if (editorRef.current) {
      editorRef.current.innerHTML = tpl.body;
    }
  };

  const execFormat = (cmd: string) => {
    if (previewMode) return;
    document.execCommand(cmd, false);
    if (editorRef.current) {
      setBodyHtml(editorRef.current.innerHTML);
    }
  };

  const insertVariable = (chip: string) => {
    if (previewMode) return;
    const el = editorRef.current;
    if (!el) {
      setBodyHtml((prev) => `${prev} ${chip}`);
      return;
    }
    el.focus();
    const ok = document.execCommand("insertText", false, ` ${chip} `);
    if (!ok) {
      el.innerHTML = `${el.innerHTML} ${chip}`;
    }
    setBodyHtml(el.innerHTML);
  };

  const previewHtml = useMemo(() => {
    const sample = students[0];
    const replaced = bodyHtml
      .replace(/\{\s*Name\s*\}/gi, sample?.name || "Student Name")
      .replace(
        /\{\s*EnrollmentNo\s*\}/gi,
        sample?.enrollmentNo || "23010101001"
      )
      .replace(/\{\s*Department\s*\}/gi, sample?.departmentName || "Department")
      .replace(/\{\s*MentorName\s*\}/gi, mentorName)
      .replace(/\{\s*CollegeName\s*\}/gi, collegeName);
    return sanitizeEmailHtml(replaced);
  }, [bodyHtml, students, mentorName, collegeName]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTargetSids.length === 0) {
      toast.error("Please select at least one assigned student.");
      return;
    }
    const latestHtml = editorRef.current
      ? editorRef.current.innerHTML
      : bodyHtml;
    if (subject.trim().length < 3) {
      toast.error("Please enter a subject (min 3 characters).");
      return;
    }
    if (latestHtml.trim().length < 5) {
      toast.error("Please write a message body.");
      return;
    }

    setSending(true);
    try {
      const res = await trackedFetch("/api/mentor/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentSids: activeTargetSids,
          subject: subject.trim(),
          bodyHtml: latestHtml,
          category,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || data.message || "Failed to send announcement");
        return;
      }
      toast.success(data.message);
      setSelectedSids([]);
      setRecipientMode("SELECTED");
      setDropdownOpen(false);
      await loadData();
    } catch {
      toast.error("Network error while sending announcement");
    } finally {
      setSending(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.recipientName.toLowerCase().includes(q) ||
        h.recipientEmail.toLowerCase().includes(q) ||
        h.subject.toLowerCase().includes(q)
    );
  }, [history, historySearch]);

  const totalHistoryPages = Math.max(
    1,
    Math.ceil(filteredHistory.length / historyPageSize)
  );
  const safeHistoryPage = Math.min(historyPage, totalHistoryPages);
  const pagedHistory = filteredHistory.slice(
    (safeHistoryPage - 1) * historyPageSize,
    safeHistoryPage * historyPageSize
  );

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Mentee Announcements
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Send exam reminders, study links, or meeting notices directly to
            your assigned students.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab("compose")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${tab === "compose"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <Megaphone className="size-4" />
            Compose
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${tab === "history"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <History className="size-4" />
            Sent History
            {history.length > 0 && (
              <Badge variant="secondary" className="ml-0.5 text-[10px]">
                {history.length}
              </Badge>
            )}
          </button>
        </div>
      </div>

      {loading ? (
        <Card className="rounded-2xl">
          <CardContent className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading your assigned mentees...
          </CardContent>
        </Card>
      ) : tab === "compose" ? (
        <Card className="rounded-2xl">
          <CardContent className="p-6">
            <form onSubmit={handleSend} className="space-y-6">
              {/* 1. Select Recipients (Horizontal Pills) */}
              <div className="space-y-2.5">
                <Label className="text-sm font-semibold text-foreground">
                  Select Recipients
                  <span className="ml-0.5 text-red-600" aria-hidden="true">
                    *
                  </span>
                </Label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={recipientMode === "SELECTED" ? "default" : "outline"}
                    onClick={() => setRecipientMode("SELECTED")}
                    className="gap-2"
                  >
                    <Users className="size-4" />
                    Selected Mentees
                  </Button>
                  {/* <Button
                    type="button"
                    size="sm"
                    variant={recipientMode === "ALL" ? "default" : "outline"}
                    onClick={() => {
                      setRecipientMode("ALL");
                      setDropdownOpen(false);
                    }}
                    className="gap-2"
                  >
                    <GraduationCap className="size-4" />
                    All Assigned Mentees ({students.length})
                  </Button> */}
                </div>
              </div>

              {/* 2. Recipient Multi-Select Dropdown Box */}
              {recipientMode === "SELECTED" ? (
                <div
                  ref={dropdownRef}
                  className="rounded-xl border border-border bg-muted/15 p-4 space-y-2.5 relative"
                >
                  <Label className="text-sm font-semibold text-foreground">
                    Select Assigned Mentees
                    <span className="ml-0.5 text-red-600" aria-hidden="true">
                      *
                    </span>
                  </Label>

                  <button
                    type="button"
                    onClick={() => setDropdownOpen((o) => !o)}
                    className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3.5 text-sm text-left transition-colors hover:bg-muted/30 cursor-pointer"
                  >
                    <span
                      className={
                        selectedSids.length === 0
                          ? "text-muted-foreground"
                          : "font-medium text-foreground truncate"
                      }
                    >
                      {selectedSids.length === 0
                        ? "Select one or more assigned mentees..."
                        : `${selectedSids.length} mentee${selectedSids.length === 1 ? "" : "s"} selected`}
                    </span>
                    <ChevronDown
                      className={`size-4 shrink-0 text-muted-foreground transition-transform ${dropdownOpen ? "rotate-180" : ""
                        }`}
                    />
                  </button>

                  {/* Selected Chips */}
                  {selectedStudents.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {selectedStudents.slice(0, 8).map((s) => (
                        <span
                          key={s.sid}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground"
                        >
                          {s.name}
                          <button
                            type="button"
                            onClick={() => toggleStudent(s.sid)}
                            aria-label={`Remove ${s.name}`}
                            className="text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <X className="size-3" />
                          </button>
                        </span>
                      ))}
                      {selectedStudents.length > 8 && (
                        <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                          +{selectedStudents.length - 8} more
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedSids([])}
                        className="text-xs font-medium text-muted-foreground hover:text-foreground underline ml-1 cursor-pointer"
                      >
                        Clear all
                      </button>
                    </div>
                  )}

                  {/* Dropdown Panel */}
                  {dropdownOpen && (
                    <div className="absolute left-4 right-4 top-[calc(100%-0.25rem)] z-30 rounded-xl border border-border bg-card shadow-xl overflow-hidden">
                      <div className="p-2.5 border-b border-border flex flex-wrap items-center gap-2">
                        <div className="relative flex-1 min-w-[180px]">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                          <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search name, enrollment, email..."
                            className="h-9 pl-8 text-sm"
                            autoFocus
                          />
                        </div>
                        {filteredStudents.length > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 text-xs"
                            onClick={toggleAllVisible}
                          >
                            {filteredStudents.every((s) =>
                              selectedSids.includes(s.sid)
                            )
                              ? "Unselect Visible"
                              : "Select All"}
                          </Button>
                        )}
                      </div>

                      {students.length === 0 ? (
                        <p className="p-6 text-center text-xs text-muted-foreground">
                          No active assigned mentees found.
                        </p>
                      ) : filteredStudents.length === 0 ? (
                        <p className="p-6 text-center text-xs text-muted-foreground">
                          No matching students found.
                        </p>
                      ) : (
                        <div className="max-h-64 overflow-y-auto divide-y divide-border">
                          {filteredStudents.map((student) => {
                            const checked = selectedSids.includes(student.sid);
                            return (
                              <label
                                key={student.sid}
                                className={`flex items-center gap-3 px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${checked ? "bg-primary/5" : "hover:bg-muted/40"
                                  }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleStudent(student.sid)}
                                  className="size-4 rounded border-border accent-primary shrink-0"
                                />
                                <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-foreground truncate">
                                      {student.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground truncate">
                                      <span className="font-mono">
                                        {student.enrollmentNo}
                                      </span>{" "}
                                      · {student.departmentName} · {student.email}
                                    </p>
                                  </div>
                                  {student.currentSem != null && (
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] shrink-0"
                                    >
                                      Sem {student.currentSem}
                                    </Badge>
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-border bg-muted/15 px-4 py-3 text-sm text-muted-foreground flex items-center justify-between gap-2">
                  <span>
                    This announcement will be sent to all{" "}
                    <strong className="text-foreground">
                      {students.length} active assigned mentee
                      {students.length === 1 ? "" : "s"}
                    </strong>
                    .
                  </span>
                </div>
              )}

              {/* 3. Ready-made Templates (Horizontal Pills) */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-muted-foreground">
                  Ready-made Templates
                </Label>
                <div className="flex flex-wrap gap-2">
                  {TEMPLATES.map((tpl) => {
                    const active = category === tpl.id;
                    return (
                      <Button
                        key={tpl.id}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "outline"}
                        onClick={() => applyTemplate(tpl)}
                      >
                        {tpl.label}
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Subject (Full Width) */}
              <div className="space-y-2">
                <Label
                  htmlFor="mentor-ann-subject"
                  className="text-sm font-semibold text-foreground"
                >
                  Subject
                  <span className="ml-0.5 text-red-600" aria-hidden="true">
                    *
                  </span>
                </Label>
                <Input
                  id="mentor-ann-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={200}
                  placeholder="e.g., Upcoming Exam Reminder — {Department}"
                  className="h-11"
                  required
                />
              </div>

              {/* 5. Description / Email Body (Full Width with Toolbar) */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-foreground">
                  Description / Email Body
                  <span className="ml-0.5 text-red-600" aria-hidden="true">
                    *
                  </span>
                </Label>

                <div className="rounded-xl border border-input bg-background overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={() => execFormat("bold")}
                        disabled={previewMode}
                        title="Bold"
                      >
                        <Bold className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={() => execFormat("italic")}
                        disabled={previewMode}
                        title="Italic"
                      >
                        <Italic className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={() => execFormat("insertUnorderedList")}
                        disabled={previewMode}
                        title="Bullet List"
                      >
                        <List className="size-4" />
                      </Button>
                      <div className="h-4 w-px bg-border mx-1 hidden sm:block" />
                      <div className="flex flex-wrap items-center gap-1">
                        {VARIABLES.map((v) => (
                          <button
                            key={v}
                            type="button"
                            disabled={previewMode}
                            onClick={() => insertVariable(v)}
                            className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-mono text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50 cursor-pointer"
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        title="Reset template"
                        onClick={() => {
                          const tpl =
                            TEMPLATES.find((t) => t.id === category) ||
                            TEMPLATES[0];
                          applyTemplate(tpl);
                        }}
                      >
                        <RotateCcw className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => setPreviewMode((p) => !p)}
                      >
                        <Eye className="size-3.5" />
                        {previewMode ? "Edit" : "Preview"}
                      </Button>
                    </div>
                  </div>

                  {previewMode ? (
                    <div
                      className="min-h-[240px] p-5 text-sm leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: previewHtml }}
                    />
                  ) : (
                    <div
                      ref={editorRef}
                      contentEditable
                      suppressContentEditableWarning
                      onInput={(e) => setBodyHtml(e.currentTarget.innerHTML)}
                      className="min-h-[240px] p-5 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-inset focus:ring-ring/30"
                    />
                  )}
                </div>
              </div>

              {/* Send Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                <p className="text-xs text-muted-foreground">
                  {activeTargetSids.length === 0
                    ? "Select at least one assigned mentee to send."
                    : `Replies go directly to your email. Ready to send to ${activeTargetSids.length} mentee${activeTargetSids.length === 1 ? "" : "s"}.`}
                </p>
                <Button
                  type="submit"
                  disabled={sending || activeTargetSids.length === 0}
                  className="gap-2 px-6"
                >
                  {sending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="size-4" />
                      Send Announcement
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        /* Sent History Tab */
        <Card className="rounded-2xl">
          <CardHeader className="border-b pb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="size-4 text-primary" />
                Sent Announcements
              </CardTitle>
              <CardDescription>
                Delivery log of announcements you have sent to your mentees.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Search recipient or subject..."
                className="pl-9"
              />
            </div>
          </CardHeader>

          {filteredHistory.length === 0 ? (
            <EmptyState
              icon={<Megaphone className="size-6" />}
              title={
                historySearch
                  ? "No matching announcements"
                  : "No announcements sent yet"
              }
              description={
                historySearch
                  ? "Try clearing your search."
                  : "Announcements you send from the Compose tab will appear here."
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Recipient</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Sent On</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedHistory.map((row) => (
                    <TableRow key={row.outboxSid}>
                      <TableCell>
                        <div className="font-semibold text-foreground text-sm">
                          {row.recipientName}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {row.recipientEmail}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-foreground max-w-[300px] truncate">
                        {row.subject}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[11px]">
                          {CATEGORY_LABEL[row.category] || "Announcement"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(row.sentAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.status === "SENT" ? (
                          <Badge variant="success" className="gap-1">
                            <CheckCircle2 className="size-3" />
                            Sent
                          </Badge>
                        ) : (
                          <Badge
                            variant="destructive"
                            title={row.lastError || "Send failed"}
                          >
                            Failed
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="p-4 border-t border-border">
                <PaginationBar
                  currentPage={safeHistoryPage}
                  pageSize={historyPageSize}
                  totalItems={filteredHistory.length}
                  itemLabel="emails"
                  onPageChange={setHistoryPage}
                  onPageSizeChange={(next) => {
                    setHistoryPageSize(next);
                    setHistoryPage(1);
                  }}
                />
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
