import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { syncExpiredSubscriptions } from "@/app/lib/billingServer";
import {
  getIncludedFeatureLabels,
  type PlanSnapshotData,
} from "@/app/lib/billingSchema";
import { ActivityStatusIds } from "@/app/lib/schemaCodes";
import { CollegesClient, type CollegeRow } from "./CollegesClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminCollegesPage() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.Role !== "SUPER_ADMIN") {
    redirect("/login");
  }

  await syncExpiredSubscriptions();

  const rows = await prisma.colleges.findMany({
    orderBy: { CreatedAt: "desc" },
    select: {
      CollegeSID: true,
      CollegeName: true,
      ShortName: true,
      CollegeCode: true,
      InstitutionType: true,
      UniversityType: { select: { TypeName: true } },
      Website: true,
      Email: true,
      Phone: true,
      Address: true,
      AddressLine1: true,
      AddressLine2: true,
      City: true,
      State: true,
      StateRef: { select: { StateName: true } },
      PinCode: true,
      Country: true,
      CreatedAt: true,
      ActivityStatusID: true,
      SubscriptionStatus: true,
      SubscriptionEndsAt: true,
      _count: {
        select: {
          Institutes: true,
          Departments: true,
          Students: true,
          Mentors: true,
        },
      },
      SubscriptionTerms: {
        orderBy: [{ CreatedAt: "desc" }],
        take: 5,
        select: {
          Status: true,
          StartsAt: true,
          EndsAt: true,
          PlanCode: true,
          Snapshot: true,
          SourceOrderID: true,
        },
      },
      BillingOrders: {
        orderBy: [{ CreatedAt: "desc" }],
        take: 5,
        select: {
          OrderID: true,
          InvoiceNumber: true,
          AmountDueMinor: true,
          Status: true,
          PlanSnapshot: true,
          TermStartsAt: true,
          TermEndsAt: true,
        },
      },
    },
  });

  const colleges: CollegeRow[] = rows.map((c) => {
    const activeTerm = c.SubscriptionTerms.find((t) => t.Status === "ACTIVE");
    const chosenTerm = activeTerm || c.SubscriptionTerms[0] || null;
    const latestOrder = c.BillingOrders[0] || null;
    const linkedOrder = chosenTerm?.SourceOrderID
      ? c.BillingOrders.find((o) => o.OrderID === chosenTerm.SourceOrderID) ||
        latestOrder
      : latestOrder;

    const snap = (chosenTerm?.Snapshot ||
      linkedOrder?.PlanSnapshot ||
      null) as unknown as Partial<PlanSnapshotData> | null;

    let selectedPlan: CollegeRow["selectedPlan"] = null;
    if (snap?.planName || chosenTerm || linkedOrder) {
      const featureGroups = snap?.mentoraFeatures || snap?.aiFeatures
        ? getIncludedFeatureLabels(snap as PlanSnapshotData)
        : { mentora: [], ai: [] };
      const includedLabels = [...featureGroups.mentora, ...featureGroups.ai]
        .filter((f) => f.included)
        .map((f) => f.label);

      selectedPlan = {
        planName: snap?.planName || chosenTerm?.PlanCode || "Plan",
        billingCycle: snap?.billingCycle || null,
        status: chosenTerm?.Status || c.SubscriptionStatus || "NONE",
        startsAt:
          chosenTerm?.StartsAt?.toISOString() ||
          linkedOrder?.TermStartsAt?.toISOString() ||
          null,
        endsAt:
          chosenTerm?.EndsAt?.toISOString() ||
          c.SubscriptionEndsAt?.toISOString() ||
          linkedOrder?.TermEndsAt?.toISOString() ||
          null,
        priceInr:
          snap?.negotiatedPriceInr !== undefined
            ? Math.round(Number(snap.negotiatedPriceInr))
            : linkedOrder
              ? Math.round(linkedOrder.AmountDueMinor / 100)
              : null,
        invoiceNumber: linkedOrder?.InvoiceNumber || null,
        limits: snap?.limits
          ? {
              maxInstitutes: Number(snap.limits.maxInstitutes ?? 0),
              maxDepartments: Number(snap.limits.maxDepartments ?? 0),
              maxStudents: Number(snap.limits.maxStudents ?? 0),
              maxMentors: Number(snap.limits.maxMentors ?? 0),
            }
          : null,
        features: includedLabels,
      };
    }

    return {
      CollegeSID: c.CollegeSID,
      CollegeName: c.CollegeName,
      ShortName: c.ShortName,
      CollegeCode: c.CollegeCode,
      InstitutionType: c.UniversityType?.TypeName || c.InstitutionType,
      Website: c.Website,
      Email: c.Email,
      Phone: c.Phone,
      Address: c.Address,
      AddressLine1: c.AddressLine1,
      AddressLine2: c.AddressLine2,
      City: c.City,
      State: c.StateRef?.StateName || c.State,
      PinCode: c.PinCode,
      Country: c.Country,
      CreatedAt: c.CreatedAt.toISOString(),
      IsActive: c.ActivityStatusID === ActivityStatusIds.ACTIVE,
      SubscriptionStatus: c.SubscriptionStatus,
      SubscriptionEndsAt: c.SubscriptionEndsAt?.toISOString() || null,
      instituteCount: c._count.Institutes,
      departmentCount: c._count.Departments,
      studentCount: c._count.Students,
      mentorCount: c._count.Mentors,
      selectedPlan,
    };
  });

  return <CollegesClient initialColleges={colleges} />;
}
