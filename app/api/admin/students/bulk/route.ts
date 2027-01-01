import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { logAuditEvent } from "@/app/lib/audit";
import {
  ActivityStatusIds,
  SchemaCodes,
  isValidSID,
} from "@/app/lib/schemaCodes";

const BulkStudentSchema = z.object({
  studentSids: z
    .array(
      z
        .string()
        .trim()
        .refine((v) => isValidSID(v, SchemaCodes.Student), "Invalid student ID")
    )
    .min(1, "Select at least one student")
    .max(500, "Maximum 500 students per bulk action"),
  action: z.enum(["ACTIVATE", "DEACTIVATE", "CHANGE_DEPARTMENT"]),
  departmentSid: z
    .string()
    .trim()
    .refine(
      (v) => !v || isValidSID(v, SchemaCodes.Department),
      "Invalid department ID"
    )
    .optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }
    if (user.Role !== "ADMIN" || !user.CollegeID) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Admin access required" },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = BulkStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Invalid request payload",
        },
        { status: 400 }
      );
    }

    const { studentSids, action, departmentSid } = parsed.data;
    const uniqueSids = Array.from(new Set(studentSids));
    const CollegeID = user.CollegeID;

    let updatedCount = 0;
    let targetDeptName: string | null = null;

    if (action === "ACTIVATE") {
      const res = await prisma.students.updateMany({
        where: { CollegeID, StudentSID: { in: uniqueSids } },
        data: { ActivityStatusID: ActivityStatusIds.ACTIVE },
      });
      updatedCount = res.count;
    } else if (action === "DEACTIVATE") {
      // Soft-deactivate only: preserves all historical mentoring sessions and records.
      const res = await prisma.students.updateMany({
        where: { CollegeID, StudentSID: { in: uniqueSids } },
        data: { ActivityStatusID: ActivityStatusIds.INACTIVE },
      });
      updatedCount = res.count;
    } else if (action === "CHANGE_DEPARTMENT") {
      if (!departmentSid) {
        return NextResponse.json(
          { success: false, message: "Please select a target department" },
          { status: 400 }
        );
      }

      const dept = await prisma.departments.findFirst({
        where: {
          DepartmentSID: departmentSid,
          CollegeID,
          ActivityStatusID: ActivityStatusIds.ACTIVE,
        },
        select: { DepartmentID: true, DepartmentName: true },
      });

      if (!dept) {
        return NextResponse.json(
          { success: false, message: "Selected department not found in your college" },
          { status: 404 }
        );
      }

      targetDeptName = dept.DepartmentName;

      const res = await prisma.students.updateMany({
        where: { CollegeID, StudentSID: { in: uniqueSids } },
        data: { DepartmentID: dept.DepartmentID },
      });
      updatedCount = res.count;
    }

    if (updatedCount === 0) {
      return NextResponse.json(
        { success: false, message: "No matching students found in your college" },
        { status: 404 }
      );
    }

    revalidatePath("/admin/students");
    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/at-risk");
    revalidatePath("/admin/reports");

    await logAuditEvent({
      actorUserId: user.UserID,
      actorRole: user.Role,
      collegeId: CollegeID,
      action:
        action === "ACTIVATE"
          ? "STUDENTS_BULK_ACTIVATED"
          : action === "DEACTIVATE"
            ? "STUDENTS_BULK_DEACTIVATED"
            : "STUDENTS_BULK_DEPT_CHANGED",
      reason:
        action === "CHANGE_DEPARTMENT"
          ? `Moved ${updatedCount} student(s) to ${targetDeptName}`
          : `${action === "ACTIVATE" ? "Activated" : "Soft-deactivated"} ${updatedCount} student(s)`,
      metadata: {
        action,
        affectedCount: updatedCount,
        ...(targetDeptName ? { departmentName: targetDeptName } : {}),
      },
    });

    return NextResponse.json({
      success: true,
      updatedCount,
      message:
        action === "ACTIVATE"
          ? `Activated ${updatedCount} student(s).`
          : action === "DEACTIVATE"
            ? `Deactivated ${updatedCount} student(s). Mentoring history is preserved.`
            : `Moved ${updatedCount} student(s) to ${targetDeptName}.`,
    });
  } catch (err) {
    console.error("Bulk student action error:", err);
    return NextResponse.json(
      { success: false, message: "Failed to apply bulk action" },
      { status: 500 }
    );
  }
}
