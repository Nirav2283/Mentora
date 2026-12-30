import { getSessionUser, isCollegeAccessBlocked } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { prisma } from "@/app/lib/prisma";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import { redirect } from "next/navigation";
import StudentLayoutClient from "./StudentLayoutClient";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();

  if (!sessionUser) {
    redirect("/login");
  }

  if (sessionUser.Role !== "STUDENT") {
    if (sessionUser.Role === "ADMIN") {
      redirect("/admin/dashboard");
    } else if (sessionUser.Role === "MENTOR") {
      redirect("/mentor/dashboard");
    } else {
      redirect("/login");
    }
  }

  if (isCollegeAccessBlocked(sessionUser.college)) {
    redirect("/workspace-suspended");
  }

  const [entitlements, profileImageUrl, collegeBranding] = await Promise.all([
    getCollegeEntitlements(sessionUser.CollegeID),
    createSignedProfileImageUrl(sessionUser.ProfileImagePath),
    prisma.colleges.findUnique({
      where: { CollegeID: sessionUser.CollegeID },
      select: { CollegeName: true, LogoPath: true },
    }),
  ]);

  const collegeLogoUrl = entitlements.features.featCustomBranding
    ? await createSignedProfileImageUrl(collegeBranding?.LogoPath)
    : null;

  const user = {
    name: sessionUser.Name,
    email: sessionUser.Email,
    role: sessionUser.Role,
    collegeName:
      collegeBranding?.CollegeName ||
      sessionUser.college?.CollegeName ||
      "Unknown College",
    collegeLogoUrl,
    profileImageUrl,
  };

  return (
    <StudentLayoutClient user={user} entitlements={entitlements}>
      {children}
    </StudentLayoutClient>
  );
}
