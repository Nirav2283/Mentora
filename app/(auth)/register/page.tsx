import React from "react";
import { prisma } from "@/app/lib/prisma";
import { getCollegeLookupOptions } from "@/app/lib/collegeLookups";
import { mapPlanRowToDTO, type SubscriptionPlanDTO } from "@/app/lib/planSchema";
import { CollegeRegisterWizard } from "./CollegeRegisterWizard";

export const dynamic = "force-dynamic";

export default async function RegisterPage(props: {
  searchParams?: Promise<{ plan?: string; planName?: string }>;
}) {
  const searchParams = await props.searchParams;
  const planSid = searchParams?.plan?.trim() || "";
  const planName = searchParams?.planName?.trim() || "";

  let selectedPlan: SubscriptionPlanDTO | null = null;
  let explicitSelection = false;

  if (planSid) {
    const row = await prisma.subscriptionPlans.findFirst({
      where: { PlanSID: planSid, IsPublished: 1 },
    });
    if (row) {
      selectedPlan = mapPlanRowToDTO(row);
      explicitSelection = true;
    }
  } else if (planName) {
    const row = await prisma.subscriptionPlans.findFirst({
      where: {
        Name: { equals: planName, mode: "insensitive" },
        IsPublished: 1,
      },
    });
    if (row) {
      selectedPlan = mapPlanRowToDTO(row);
      explicitSelection = true;
    }
  }

  // Fallback to default Free / TRY_FREE published plan when none is specified
  if (!selectedPlan) {
    const freeRow = await prisma.subscriptionPlans.findFirst({
      where: { IsPublished: 1, CtaType: "TRY_FREE" },
      orderBy: [{ DisplayOrder: "asc" }, { PlanID: "asc" }],
    });
    if (freeRow) {
      selectedPlan = mapPlanRowToDTO(freeRow);
    }
  }

  const { universityTypes, states } = await getCollegeLookupOptions();

  return (
    <CollegeRegisterWizard
      selectedPlan={selectedPlan}
      explicitSelection={explicitSelection}
      universityTypes={universityTypes}
      states={states}
    />
  );
}
