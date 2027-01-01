import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { getSessionUser } from "@/app/lib/auth";
import { redactAuditMetadata } from "@/app/lib/audit";
import ActivityLogClient, { type ActivityLogRow } from "./ActivityLogClient";

export const dynamic = "force-dynamic";

export default async function ActivityLogPage() {
  const user = await getSessionUser();
  if (!user || user.Role !== "ADMIN") redirect("/login");

  const CollegeID = user.CollegeID;

  const logs = await prisma.subscriptionAuditLogs.findMany({
    where: {
      CollegeID,
      NOT: { ActorRole: "SUPER_ADMIN" },
    },
    orderBy: { CreatedAt: "desc" },
    take: 300,
    select: {
      AuditSID: true,
      ActorUserID: true,
      ActorRole: true,
      Action: true,
      Reason: true,
      Metadata: true,
      CreatedAt: true,
    },
  });

  const actorIds = Array.from(
    new Set(
      logs
        .map((l) => l.ActorUserID)
        .filter((id): id is number => typeof id === "number")
    )
  );

  const actors =
    actorIds.length > 0
      ? await prisma.users.findMany({
          where: { UserID: { in: actorIds }, CollegeID },
          select: { UserID: true, Name: true, Email: true },
        })
      : [];

  const actorMap = new Map(actors.map((a) => [a.UserID, a]));

  const rows: ActivityLogRow[] = logs.map((l) => {
    const actor = l.ActorUserID ? actorMap.get(l.ActorUserID) : null;
    const safeMeta = l.Metadata
      ? (redactAuditMetadata(l.Metadata) as Record<string, unknown>)
      : null;

    return {
      auditSid: l.AuditSID,
      action: l.Action,
      actorRole: l.ActorRole || "SYSTEM",
      actorName: actor?.Name || (l.ActorRole === "SYSTEM" ? "System" : "College User"),
      actorEmail: actor?.Email || null,
      reason: l.Reason || null,
      metadata: safeMeta,
      createdAt: l.CreatedAt.toISOString(),
    };
  });

  const actions = Array.from(new Set(rows.map((r) => r.action))).sort((a, b) =>
    a.localeCompare(b)
  );

  return <ActivityLogClient rows={rows} actions={actions} />;
}
