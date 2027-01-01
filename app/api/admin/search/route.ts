import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { checkDistributedRateLimit } from "@/app/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || user.Role !== "ADMIN" || !user.CollegeID) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rl = await checkDistributedRateLimit(
      `admin-quick-search:${user.UserID}`,
      60,
      60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many search requests. Please slow down." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const rawQ = req.nextUrl.searchParams.get("q") || "";
    const q = rawQ.trim().slice(0, 80);

    if (q.length < 2) {
      return NextResponse.json({
        students: [],
        mentors: [],
        departments: [],
      });
    }

    const CollegeID = user.CollegeID;

    const [students, mentors, departments] = await Promise.all([
      prisma.students.findMany({
        where: {
          CollegeID,
          OR: [
            { User: { Name: { contains: q, mode: "insensitive" } } },
            { EnrollmentNo: { contains: q, mode: "insensitive" } },
            { User: { Email: { contains: q, mode: "insensitive" } } },
          ],
        },
        orderBy: { User: { Name: "asc" } },
        take: 5,
        select: {
          StudentSID: true,
          EnrollmentNo: true,
          CurrentSem: true,
          User: { select: { Name: true } },
          Department: { select: { DepartmentName: true } },
        },
      }),
      prisma.mentors.findMany({
        where: {
          CollegeID,
          OR: [
            { User: { Name: { contains: q, mode: "insensitive" } } },
            { User: { Email: { contains: q, mode: "insensitive" } } },
            { Department: { DepartmentName: { contains: q, mode: "insensitive" } } },
          ],
        },
        orderBy: { User: { Name: "asc" } },
        take: 5,
        select: {
          MentorSID: true,
          User: { select: { Name: true } },
          Department: { select: { DepartmentName: true } },
        },
      }),
      prisma.departments.findMany({
        where: {
          CollegeID,
          OR: [
            { DepartmentName: { contains: q, mode: "insensitive" } },
            { DepartmentCode: { contains: q, mode: "insensitive" } },
          ],
        },
        orderBy: { DepartmentName: "asc" },
        take: 5,
        select: {
          DepartmentSID: true,
          DepartmentName: true,
          DepartmentCode: true,
        },
      }),
    ]);

    return NextResponse.json({
      students: students.map((s) => ({
        sid: s.StudentSID,
        name: s.User.Name,
        enrollmentNo: s.EnrollmentNo,
        departmentName: s.Department?.DepartmentName ?? "Unassigned",
        currentSem: s.CurrentSem,
      })),
      mentors: mentors.map((m) => ({
        sid: m.MentorSID,
        name: m.User.Name,
        departmentName: m.Department?.DepartmentName ?? "General",
      })),
      departments: departments.map((d) => ({
        sid: d.DepartmentSID,
        name: d.DepartmentName,
        code: d.DepartmentCode,
      })),
    });
  } catch (err) {
    console.error("Admin quick search error:", err);
    return NextResponse.json(
      { error: "Search failed" },
      { status: 500 }
    );
  }
}
