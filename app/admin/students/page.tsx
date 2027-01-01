import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import {
  buildLimitExceededMessage,
  isLimitReached,
  formatLimitLabel,
} from "@/app/lib/entitlementTypes";
import { GuardedAddButton } from "@/app/components/LimitReachedModal";
import DeleteButton from "@/app/ui/DeleteButton";
import { revalidatePath } from "next/cache";
import Search from "@/app/ui/Search";
import { Card, CardContent } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import { createSignedProfileImageUrls } from "@/app/lib/supabaseStorage";
import { GraduationCap, Users, Upload } from "lucide-react";
import { EmptyState } from "@/app/components/EmptyState";
import { PaginationBar } from "@/app/components/PaginationBar";
import StudentBulkTableClient from "./StudentBulkTableClient";
import {
  AccountStatusCodeById,
  ActivityStatusIds,
  RoleIds,
  SchemaCodes,
  isValidSID,
} from "@/app/lib/schemaCodes";

const ALLOWED_PAGE_SIZES = [5, 10, 15, 20, 30] as const;

async function deleteStudent(formData: FormData) {
  "use server";
  const user = await getSessionUser();
  if (!user || user.Role !== "ADMIN") return;

  const studentSid = String(formData.get("studentSid") ?? "").trim();
  if (!isValidSID(studentSid, SchemaCodes.Student)) return;

  const student = await prisma.students.findFirst({
    where: { StudentSID: studentSid, CollegeID: user.CollegeID },
    select: { UserID: true },
  });
  if (student) {
    await prisma.users.deleteMany({
      where: {
        UserID: student.UserID,
        CollegeID: user.CollegeID,
        RoleID: RoleIds.STUDENT,
      },
    });
  }
  revalidatePath("/admin/students");
  revalidatePath("/admin/dashboard");
}

export default async function StudentListPage(props: {
  searchParams?: Promise<{ query?: string; page?: string; pageSize?: string }>;
}) {
  const searchParams = await props.searchParams;
  const query = searchParams?.query || "";
  const parsedSize = Number(searchParams?.pageSize || "10");
  const pageSize = ALLOWED_PAGE_SIZES.includes(parsedSize as (typeof ALLOWED_PAGE_SIZES)[number])
    ? parsedSize
    : 10;
  const parsedPage = Number(searchParams?.page || "1");
  const requestedPage = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const user = await getSessionUser();

  if (!user || user.Role !== "ADMIN") redirect("/login");

  const CollegeID = user.CollegeID;
  const entitlements = await getCollegeEntitlements(CollegeID);
  const studentLimit = entitlements.limits.maxStudents;
  const studentCountTotal = entitlements.usage.students;
  const studentLimitReached =
    !entitlements.hasActivePlan ||
    isLimitReached(studentCountTotal, studentLimit);
  const studentLimitMsg = buildLimitExceededMessage({
    resource: "students",
    current: studentCountTotal,
    limit: studentLimit,
    addCount: 1,
    planName: entitlements.planName,
    hasActivePlan: entitlements.hasActivePlan,
  });

  const whereClause = {
    CollegeID,
    OR: [
      { User: { Name: { contains: query, mode: "insensitive" as const } } },
      { User: { Email: { contains: query, mode: "insensitive" as const } } },
      { Department: { DepartmentName: { contains: query, mode: "insensitive" as const } } },
      { Department: { Institute: { InstituteCode: { contains: query, mode: "insensitive" as const } } } },
      { Department: { Institute: { InstituteName: { contains: query, mode: "insensitive" as const } } } },
      { EnrollmentNo: { contains: query, mode: "insensitive" as const } },
      ...(query ? [{ StudentSID: { contains: query, mode: "insensitive" as const } }] : []),
    ],
  };

  const totalStudents = await prisma.students.count({ where: whereClause });
  const totalPages = Math.max(1, Math.ceil(totalStudents / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);

  const [students, departments] = await Promise.all([
    prisma.students.findMany({
      where: whereClause,
      orderBy: { StudentID: "desc" },
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
      select: {
        StudentSID: true,
        ActivityStatusID: true,
        CurrentSem: true,
        User: { select: { Name: true, Email: true, AccountStatusID: true, ProfileImagePath: true } },
        Department: {
          select: {
            DepartmentName: true,
            Institute: {
              select: {
                InstituteCode: true,
                InstituteName: true,
                DegreeName: true,
              },
            },
          },
        },
        StudentMentors: {
          where: { OR: [{ ToDate: null }, { ToDate: { gt: new Date() } }] },
          orderBy: { CreatedAt: "desc" },
          take: 1,
          select: { Mentor: { select: { User: { select: { Name: true } } } } },
        },
      },
    }),
    prisma.departments.findMany({
      where: { CollegeID, ActivityStatusID: ActivityStatusIds.ACTIVE },
      orderBy: { DepartmentName: "asc" },
      select: { DepartmentSID: true, DepartmentName: true },
    }),
  ]);

  const signedUrlMap = await createSignedProfileImageUrls(
    students.map((s) => s.User.ProfileImagePath)
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Search and Actions Bar */}
      <Card>
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <Search placeholder="Search by name, email, or ID..." />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={studentLimitReached ? "destructive" : "secondary"}
              className="text-xs px-2.5 py-1 font-semibold"
            >
              {studentCountTotal.toLocaleString("en-IN")} / {formatLimitLabel(studentLimit)} students
            </Badge>
            {entitlements.features.featMentorMapping && (
              <Link href="/admin/students/promote">
                <Button variant="outline" className="gap-2">
                  <GraduationCap className="size-4" />
                  Batch Promotion
                </Button>
              </Link>
            )}
            {entitlements.features.featCsvImport && (
              <Link href="/admin/students/import">
                <Button variant="outline" className="gap-2">
                  <Upload className="size-4" />
                  Import CSV
                </Button>
              </Link>
            )}
            <GuardedAddButton
              href="/admin/students/add"
              label="Add Student"
              blocked={studentLimitReached}
              modalTitle="Student Limit Reached"
              modalMessage={studentLimitMsg}
              current={studentCountTotal}
              limit={studentLimit}
              planName={entitlements.planName}
            />
          </div>
        </CardContent>
      </Card>

      {/* Student Table */}
      <Card>
        {students.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" />}
            title={query ? "No matching students found" : "No students registered yet"}
            description={
              query
                ? `No students matched "${query}". Try searching with a different name, email, or enrollment number.`
                : "Add your first student to start managing mentoring assignments and sessions."
            }
            action={
              !query ? (
                <GuardedAddButton
                  href="/admin/students/add"
                  label="Add Student"
                  blocked={studentLimitReached}
                  modalTitle="Student Limit Reached"
                  modalMessage={studentLimitMsg}
                  current={studentCountTotal}
                  limit={studentLimit}
                  planName={entitlements.planName}
                />
              ) : undefined
            }
          />
        ) : (
          <StudentBulkTableClient
            students={students.map((student) => ({
              studentSid: student.StudentSID,
              name: student.User.Name,
              email: student.User.Email,
              profileImageUrl: student.User.ProfileImagePath
                ? signedUrlMap[student.User.ProfileImagePath] ?? null
                : null,
              instituteCode: student.Department?.Institute?.InstituteCode ?? null,
              instituteName: student.Department?.Institute?.InstituteName ?? null,
              degreeName: student.Department?.Institute?.DegreeName ?? null,
              departmentName: student.Department?.DepartmentName || "Unassigned",
              currentSem: student.CurrentSem,
              mentorName: student.StudentMentors[0]?.Mentor?.User?.Name || null,
              isActive: student.ActivityStatusID === ActivityStatusIds.ACTIVE,
              accountStatus:
                AccountStatusCodeById[student.User.AccountStatusID] ?? "INVITED",
            }))}
            departments={departments.map((d) => ({
              sid: d.DepartmentSID,
              name: d.DepartmentName,
            }))}
            deleteStudentAction={deleteStudent}
          />
        )}
        <PaginationBar
          currentPage={currentPage}
          totalItems={totalStudents}
          pageSize={pageSize}
          itemLabel="students"
        />
      </Card>
    </div>
  );
}
