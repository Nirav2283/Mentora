import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import { SuperAdminLayoutClient } from "./SuperAdminLayoutClient";

export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();

  if (!sessionUser) {
    redirect("/login");
  }

  if (sessionUser.Role !== "SUPER_ADMIN") {
    if (sessionUser.Role === "ADMIN") redirect("/admin/dashboard");
    if (sessionUser.Role === "MENTOR") redirect("/mentor/dashboard");
    if (sessionUser.Role === "STUDENT") redirect("/student/dashboard");
    redirect("/login");
  }

  const [profileImageUrl, closureLogs] = await Promise.all([
    createSignedProfileImageUrl(sessionUser.ProfileImagePath),
    prisma.subscriptionAuditLogs
      .findMany({
        where: { Action: "CLOSURE_REQUESTED" },
        orderBy: { CreatedAt: "desc" },
        take: 200,
        select: { Metadata: true },
      })
      .catch(() => []),
  ]);

  const pendingCancellations = closureLogs.filter((row) => {
    const meta =
      row.Metadata &&
      typeof row.Metadata === "object" &&
      !Array.isArray(row.Metadata)
        ? (row.Metadata as Record<string, unknown>)
        : {};
    return meta.status !== "RESOLVED" && meta.status !== "DISMISSED";
  }).length;

  return (
    <SuperAdminLayoutClient
      user={{
        name: sessionUser.Name,
        email: sessionUser.Email,
        profileImageUrl,
      }}
      pendingCancellations={pendingCancellations}
    >
      {children}
    </SuperAdminLayoutClient>
  );
}
