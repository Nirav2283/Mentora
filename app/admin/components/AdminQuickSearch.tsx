"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CreditCard,
  GraduationCap,
  History,
  Landmark,
  LayoutDashboard,
  Loader2,
  Mail,
  ScrollText,
  Search,
  Settings,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { CollegeEntitlements } from "@/app/lib/entitlementTypes";

interface SearchResults {
  students: Array<{
    sid: string;
    name: string;
    enrollmentNo: string;
    departmentName: string;
    currentSem: number | null;
  }>;
  mentors: Array<{
    sid: string;
    name: string;
    departmentName: string;
  }>;
  departments: Array<{
    sid: string;
    name: string;
    code: string | null;
  }>;
}

interface QuickItem {
  id: string;
  label: string;
  sublabel: string;
  href: string;
  group: "Pages" | "Students" | "Mentors" | "Departments";
  icon: React.ComponentType<{ className?: string }>;
}

export function AdminQuickSearch({
  entitlements,
}: {
  entitlements: CollegeEntitlements;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResults>({
    students: [],
    mentors: [],
    departments: [],
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const features = entitlements.features;

  const pageItems = useMemo<QuickItem[]>(() => {
    const items: QuickItem[] = [
      { id: "p-dash", label: "Dashboard", sublabel: "Overview & workload", href: "/admin/dashboard", group: "Pages", icon: LayoutDashboard },
      { id: "p-risk", label: "At-Risk Watchlist", sublabel: "High stress & low attendance", href: "/admin/at-risk", group: "Pages", icon: AlertTriangle },
      { id: "p-stu", label: "Student List", sublabel: "Manage & bulk actions", href: "/admin/students", group: "Pages", icon: GraduationCap },
      { id: "p-men", label: "Mentor List", sublabel: "Manage mentors", href: "/admin/mentors", group: "Pages", icon: Users },
      { id: "p-dept", label: "Departments", sublabel: "Manage departments", href: "/admin/departments", group: "Pages", icon: Building2 },
      { id: "p-inst", label: "Institutes & Programs", sublabel: "Manage institutes", href: "/admin/institutes", group: "Pages", icon: Landmark },
      { id: "p-log", label: "Activity Log", sublabel: "College audit trail", href: "/admin/activity-log", group: "Pages", icon: ScrollText },
      { id: "p-bill", label: "Plan & Billing", sublabel: "Subscription & invoices", href: "/admin/subscription", group: "Pages", icon: CreditCard },
      { id: "p-set", label: "Settings", sublabel: "Profile, defaults & branding", href: "/admin/settings", group: "Pages", icon: Settings },
    ];
    if (features.featMentorMapping) {
      items.push({ id: "p-map", label: "Assign Mentor", sublabel: "Mentor-student mapping", href: "/admin/mentors/assignmentor", group: "Pages", icon: UserCheck });
      items.push({ id: "p-pro", label: "Batch Promotion", sublabel: "Promote semester batches", href: "/admin/students/promote", group: "Pages", icon: GraduationCap });
    }
    if (features.featEmailReminders) {
      items.push({ id: "p-mail", label: "Email Center", sublabel: "Send announcements", href: "/admin/emails", group: "Pages", icon: Mail });
      items.push({ id: "p-hist", label: "Email History", sublabel: "Sent & failed log", href: "/admin/email-history", group: "Pages", icon: History });
    }
    if (features.featReportsAnalytics) {
      items.push({ id: "p-rep", label: "Reporting & Stats", sublabel: "Analytics & NAAC pack", href: "/admin/reports", group: "Pages", icon: BarChart3 });
    }
    return items;
  }, [features]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery("");
      setResults({ students: [], mentors: [], departments: [] });
      setActiveIndex(0);
    }
  }, [open]);

  // Debounced server search
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults({ students: [], mentors: [], departments: [] });
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/admin/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = (await res.json()) as SearchResults;
        setResults({
          students: data.students || [],
          mentors: data.mentors || [],
          departments: data.departments || [],
        });
        setActiveIndex(0);
      } catch {
        // Abort or transient network error
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const allItems = useMemo<QuickItem[]>(() => {
    const q = query.trim().toLowerCase();
    const matchingPages = q
      ? pageItems.filter(
        (p) =>
          p.label.toLowerCase().includes(q) ||
          p.sublabel.toLowerCase().includes(q)
      )
      : pageItems.slice(0, 8);

    const studentItems: QuickItem[] = results.students.map((s) => ({
      id: `s-${s.sid}`,
      label: s.name,
      sublabel: `${s.enrollmentNo} · ${s.departmentName}${s.currentSem ? ` · Sem ${s.currentSem}` : ""}`,
      href: `/admin/students/${s.sid}`,
      group: "Students",
      icon: GraduationCap,
    }));

    const mentorItems: QuickItem[] = results.mentors.map((m) => ({
      id: `m-${m.sid}`,
      label: m.name,
      sublabel: m.departmentName,
      href: `/admin/mentors/${m.sid}`,
      group: "Mentors",
      icon: Users,
    }));

    const deptItems: QuickItem[] = results.departments.map((d) => ({
      id: `d-${d.sid}`,
      label: d.name,
      sublabel: d.code || "Department",
      href: "/admin/departments",
      group: "Departments",
      icon: Building2,
    }));

    return [...studentItems, ...mentorItems, ...deptItems, ...matchingPages];
  }, [query, pageItems, results]);

  const navigateTo = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        allItems.length > 0 ? (prev + 1) % allItems.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        allItems.length > 0 ? (prev - 1 + allItems.length) % allItems.length : 0
      );
    } else if (e.key === "Enter" && allItems[activeIndex]) {
      e.preventDefault();
      navigateTo(allItems[activeIndex].href);
    }
  };

  const groups: Array<"Students" | "Mentors" | "Departments" | "Pages"> = [
    "Students",
    "Mentors",
    "Departments",
    "Pages",
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer sm:w-64 md:w-80 lg:w-96"
        aria-label="Quick search (Ctrl+K)"
      >
        <span className="flex items-center gap-2 min-w-0">
          <Search className="size-3.5 shrink-0" />
          <span className="hidden sm:inline truncate">Quick search...</span>
        </span>
        <kbd className="hidden md:inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground shrink-0">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-xs px-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick Search"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-border bg-background shadow-2xl overflow-hidden"
            style={{ fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Search Input */}
            <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3.5">
              {loading ? (
                <Loader2 className="size-4 text-muted-foreground animate-spin shrink-0" />
              ) : (
                <Search className="size-4 text-muted-foreground shrink-0" />
              )}
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search students, enrollments, mentors, departments, or pages..."
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                aria-label="Close quick search"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Results Body */}
            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-3">
              {allItems.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  {loading
                    ? "Searching..."
                    : `No matches found for "${query.trim()}".`}
                </div>
              ) : (
                groups.map((group) => {
                  const groupItems = allItems.filter((i) => i.group === group);
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={group}>
                      <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {group}
                      </p>
                      <div className="space-y-0.5">
                        {groupItems.map((item) => {
                          const globalIdx = allItems.indexOf(item);
                          const isActive = globalIdx === activeIndex;
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onMouseEnter={() => setActiveIndex(globalIdx)}
                              onClick={() => navigateTo(item.href)}
                              className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${isActive
                                ? "bg-muted text-foreground"
                                : "text-foreground hover:bg-muted/60"
                                }`}
                            >
                              <div className="flex size-8 items-center justify-center rounded-lg bg-card border border-border shrink-0">
                                <Icon className="size-4 text-muted-foreground" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold truncate">
                                  {item.label}
                                </p>
                                <p className="text-xs text-muted-foreground truncate">
                                  {item.sublabel}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Hints */}
            <div className="flex items-center justify-between border-t border-border bg-card px-4 py-2.5 text-[11px] text-muted-foreground">
              <span>Type 2+ characters to search records</span>
              <div className="hidden sm:flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Open</span>
                <span>Esc Close</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
