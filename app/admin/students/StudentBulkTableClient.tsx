"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  Eye,
  Loader2,
  Pencil,
  User,
  UserMinus,
  X,
} from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import { ProfileAvatar } from "@/app/components/ProfileAvatar";
import { ThemedSelect } from "@/app/components/ui/themed-select";
import DeleteButton from "@/app/ui/DeleteButton";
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
} from "@/app/components/ui/alert-dialog";

export interface StudentTableRowItem {
  studentSid: string;
  name: string;
  email: string;
  profileImageUrl: string | null;
  instituteCode: string | null;
  instituteName: string | null;
  degreeName: string | null;
  departmentName: string;
  currentSem: number | null;
  mentorName: string | null;
  isActive: boolean;
  accountStatus: string;
}

interface StudentBulkTableClientProps {
  students: StudentTableRowItem[];
  departments: Array<{ sid: string; name: string }>;
  deleteStudentAction: (formData: FormData) => Promise<void>;
}

type PendingBulkAction =
  | { type: "ACTIVATE" }
  | { type: "DEACTIVATE" }
  | { type: "CHANGE_DEPARTMENT"; departmentSid: string; departmentName: string }
  | null;

export default function StudentBulkTableClient({
  students,
  departments,
  deleteStudentAction,
}: StudentBulkTableClientProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [targetDeptSid, setTargetDeptSid] = useState<string>("");
  const [pendingAction, setPendingAction] = useState<PendingBulkAction>(null);
  const [submitting, setSubmitting] = useState(false);

  const visibleSids = students.map((s) => s.studentSid);
  const allSelected =
    visibleSids.length > 0 && visibleSids.every((id) => selected.includes(id));

  const toggleAll = () => {
    if (allSelected) {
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

  const executeBulkAction = async () => {
    if (!pendingAction || selected.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/students/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentSids: selected,
          action: pendingAction.type,
          ...(pendingAction.type === "CHANGE_DEPARTMENT"
            ? { departmentSid: pendingAction.departmentSid }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to apply bulk action.");
        return;
      }
      toast.success(data.message || "Updated students successfully.");
      setSelected([]);
      setTargetDeptSid("");
      setPendingAction(null);
      router.refresh();
    } catch {
      toast.error("Network error while applying bulk action.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {selected.length > 0 && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-border bg-primary/5 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Badge variant="default">{selected.length}</Badge>
            <span>
              student{selected.length === 1 ? "" : "s"} selected
            </span>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="ml-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5" />
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={submitting}
              onClick={() => setPendingAction({ type: "ACTIVATE" })}
              className="gap-1.5"
            >
              <CheckCircle2 className="size-4 text-emerald-600" />
              Activate
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={submitting}
              onClick={() => setPendingAction({ type: "DEACTIVATE" })}
              className="gap-1.5"
            >
              <UserMinus className="size-4 text-amber-600" />
              Deactivate
            </Button>
            {departments.length > 0 && (
              <div className="flex items-center gap-1.5">
                <div className="w-48">
                  <ThemedSelect
                    ariaLabel="Target department"
                    value={targetDeptSid}
                    onChange={setTargetDeptSid}
                    placeholder="Move to department..."
                    triggerClassName="h-9 text-xs bg-background"
                    options={departments.map((d) => ({
                      value: d.sid,
                      label: d.name,
                    }))}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={!targetDeptSid || submitting}
                  onClick={() => {
                    const dept = departments.find(
                      (d) => d.sid === targetDeptSid
                    );
                    if (!dept) return;
                    setPendingAction({
                      type: "CHANGE_DEPARTMENT",
                      departmentSid: dept.sid,
                      departmentName: dept.name,
                    });
                  }}
                  className="gap-1.5"
                >
                  <Building2 className="size-4" />
                  Move
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="w-10">
              <input
                type="checkbox"
                aria-label="Select all visible students"
                checked={allSelected}
                onChange={toggleAll}
                className="size-4 accent-primary cursor-pointer"
              />
            </TableHead>
            <TableHead>Student Details</TableHead>
            <TableHead>Institute</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Mentor</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Account Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map((student) => (
            <TableRow key={student.studentSid} className="group">
              <TableCell>
                <input
                  type="checkbox"
                  aria-label={`Select ${student.name}`}
                  checked={selected.includes(student.studentSid)}
                  onChange={() => toggleOne(student.studentSid)}
                  className="size-4 accent-primary cursor-pointer"
                />
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-4">
                  <ProfileAvatar
                    name={student.name}
                    src={student.profileImageUrl}
                  />
                  <div>
                    <div className="text-sm font-bold text-foreground">
                      {student.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {student.email}
                    </div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                {student.instituteCode ? (
                  <div
                    className="flex flex-col items-start gap-0.5"
                    title={student.instituteName ?? undefined}
                  >
                    <Badge variant="secondary" className="font-bold">
                      {student.instituteCode}
                    </Badge>
                    {student.degreeName && (
                      <span className="text-xs text-muted-foreground">
                        {student.degreeName}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                <div className="text-sm text-foreground font-medium">
                  {student.departmentName}
                </div>
                {student.currentSem ? (
                  <div className="text-xs text-muted-foreground">
                    Sem {student.currentSem}
                  </div>
                ) : null}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2 text-sm text-foreground">
                  <User className="size-4 text-muted-foreground" />
                  {student.mentorName || "Not assigned"}
                </div>
              </TableCell>
              <TableCell>
                {student.isActive ? (
                  <Badge variant="success">Active</Badge>
                ) : (
                  <Badge variant="warning">Inactive</Badge>
                )}
              </TableCell>
              <TableCell>
                <Badge
                  variant={
                    student.accountStatus === "ACTIVE"
                      ? "success"
                      : student.accountStatus === "SUSPENDED"
                        ? "destructive"
                        : "warning"
                  }
                >
                  {student.accountStatus}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Link href={`/admin/students/${student.studentSid}`}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground hover:text-foreground"
                    >
                      <Eye className="size-4" />
                    </Button>
                  </Link>
                  <Link href={`/admin/students/${student.studentSid}/edit`}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="size-4" />
                    </Button>
                  </Link>
                  <form action={deleteStudentAction}>
                    <input
                      type="hidden"
                      name="studentSid"
                      value={student.studentSid}
                    />
                    <DeleteButton />
                  </form>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AlertDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open && !submitting) setPendingAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingAction?.type === "ACTIVATE"
                ? `Activate ${selected.length} Student${selected.length === 1 ? "" : "s"}`
                : pendingAction?.type === "DEACTIVATE"
                  ? `Deactivate ${selected.length} Student${selected.length === 1 ? "" : "s"}`
                  : `Move ${selected.length} Student${selected.length === 1 ? "" : "s"}`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction?.type === "ACTIVATE"
                ? "Selected students will be marked Active and included in mentoring dashboards and watchlists."
                : pendingAction?.type === "DEACTIVATE"
                  ? "Selected students will be marked Inactive (soft deactivation). All past mentoring sessions, attendance records, and remarks remain safely preserved."
                  : pendingAction?.type === "CHANGE_DEPARTMENT"
                    ? `Selected students will be reassigned to the "${pendingAction.departmentName}" department. Their existing mentoring history will remain intact.`
                    : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void executeBulkAction();
              }}
              disabled={submitting}
              className="gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Applying...
                </>
              ) : (
                "Confirm"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
