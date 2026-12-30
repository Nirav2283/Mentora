import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import {
  CancellationRequestsClient,
  type CancellationRequestRow,
  type RequestStatus,
} from "./CancellationRequestsClient";

export const dynamic = "force-dynamic";

function readMeta(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export default async function SuperAdminCancellationRequestsPage() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.Role !== "SUPER_ADMIN") {
    redirect("/login");
  }

  const rows = await prisma.subscriptionAuditLogs.findMany({
    where: { Action: "CLOSURE_REQUESTED" },
    orderBy: { CreatedAt: "desc" },
    include: {
      Colleges: {
        select: {
          CollegeSID: true,
          CollegeName: true,
          CollegeCode: true,
          Email: true,
          Phone: true,
          SubscriptionStatus: true,
          SubscriptionEndsAt: true,
          SubscriptionTerms: {
            orderBy: { CreatedAt: "desc" },
            take: 1,
            select: { Snapshot: true },
          },
        },
      },
    },
  });

  const requests: CancellationRequestRow[] = rows.map((row) => {
    const meta = readMeta(row.Metadata);
    const rawStatus =
      typeof meta.status === "string" ? meta.status.toUpperCase() : "PENDING";
    const status: RequestStatus =
      rawStatus === "RESOLVED" || rawStatus === "DISMISSED"
        ? rawStatus
        : "PENDING";

    const latestSnap = readMeta(row.Colleges?.SubscriptionTerms?.[0]?.Snapshot);
    const planName =
      typeof latestSnap.planName === "string"
        ? latestSnap.planName
        : typeof latestSnap.name === "string"
          ? latestSnap.name
          : null;

    return {
      AuditSID: row.AuditSID,
      CreatedAt: row.CreatedAt.toISOString(),
      Reason: row.Reason,
      Status: status,
      RequestedByName:
        typeof meta.requestedByName === "string" ? meta.requestedByName : null,
      RequestedByEmail:
        typeof meta.requestedByEmail === "string"
          ? meta.requestedByEmail
          : null,
      ResolutionNote:
        typeof meta.resolutionNote === "string" ? meta.resolutionNote : null,
      CancelledSubscription: meta.cancelledSubscription === true,
      ResolvedAt:
        typeof meta.resolvedAt === "string" ? meta.resolvedAt : null,
      ResolvedByName:
        typeof meta.resolvedByName === "string" ? meta.resolvedByName : null,
      College: row.Colleges
        ? {
            CollegeSID: row.Colleges.CollegeSID,
            CollegeName: row.Colleges.CollegeName,
            CollegeCode: row.Colleges.CollegeCode,
            Email: row.Colleges.Email,
            Phone: row.Colleges.Phone,
            SubscriptionStatus: row.Colleges.SubscriptionStatus,
            SubscriptionEndsAt:
              row.Colleges.SubscriptionEndsAt?.toISOString() ?? null,
            PlanName: planName,
          }
        : null,
    };
  });

  return <CancellationRequestsClient initialRequests={requests} />;
}
