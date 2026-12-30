import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { isValidSID, SchemaCodes } from "@/app/lib/schemaCodes";
import {
  mapPlanRowToDTO,
  normalizeBillingPeriod,
  planInputSchema,
  planInputToDbFlags,
} from "@/app/lib/planSchema";
import type { PlanSnapshotData } from "@/app/lib/billingSchema";
import type { Prisma } from "@/app/generated/prisma/client";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ sid: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sid } = await params;
    if (!isValidSID(sid, SchemaCodes.Plan)) {
      return NextResponse.json({ error: "Invalid plan identifier" }, { status: 400 });
    }

    const existing = await prisma.subscriptionPlans.findUnique({
      where: { PlanSID: sid },
      select: { PlanID: true, Name: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = planInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid plan payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const row = await prisma.subscriptionPlans.update({
      where: { PlanSID: sid },
      data: {
        Name: data.name,
        BestFor: data.bestFor,
        PriceLabel: data.priceLabel,
        YearlyPrice: data.yearlyPrice?.trim() || null,
        OriginalPrice: data.originalPrice?.trim() || null,
        BillingPeriod: data.billingPeriod,
        DisplayOrder: data.displayOrder,
        CtaType: data.ctaType,
        MaxInstitutes: data.maxInstitutes,
        MaxDepartments: data.maxDepartments,
        MaxStudents: data.maxStudents,
        MaxMentors: data.maxMentors,
        ...planInputToDbFlags(data),
        TrialFeatures: data.trialFeatures?.trim() || null,
      },
    });

    // Sync live feature flags & limits to currently ACTIVE SubscriptionTerms on this plan,
    // while preserving historical billing/invoice fields on the snapshot and never touching BillingOrders.
    const now = new Date();
    const activeTerms = await prisma.subscriptionTerms.findMany({
      where: {
        Status: "ACTIVE",
        EndsAt: { gt: now },
      },
      select: {
        TermID: true,
        Snapshot: true,
      },
    });

    const syncedTerms = activeTerms.filter((term) => {
      const snap = term.Snapshot as unknown as Partial<PlanSnapshotData> | null;
      if (!snap) return false;
      if (snap.planSid) return snap.planSid === row.PlanSID;
      return (
        typeof snap.planName === "string" &&
        snap.planName.trim().toLowerCase() === existing.Name.trim().toLowerCase()
      );
    });

    if (syncedTerms.length > 0) {
      await prisma.$transaction(
        syncedTerms.map((term) => {
          const prev = (term.Snapshot ?? {}) as unknown as Partial<PlanSnapshotData>;
          const nextSnapshot: PlanSnapshotData = {
            ...(prev as PlanSnapshotData),
            planSid: row.PlanSID,
            planName: row.Name,
            bestFor: row.BestFor,
            ...(row.CtaType === "TRY_FREE" || Number(prev.negotiatedPriceInr ?? 0) === 0
              ? { billingCycle: normalizeBillingPeriod(row.BillingPeriod) }
              : {}),
            limits: {
              maxInstitutes: row.MaxInstitutes,
              maxDepartments: row.MaxDepartments,
              maxStudents: row.MaxStudents,
              maxMentors: row.MaxMentors,
            },
            aiFeatures: {
              aiVoiceCheckIn: row.AiVoiceCheckIn === 1,
              aiFeedbackPolish: row.AiFeedbackPolish === 1,
              aiWhatsappUpdates: row.AiWhatsappUpdates === 1,
              aiAdminChat: row.AiAdminChat === 1,
            },
            mentoraFeatures: {
              featCoreMentoring: row.FeatCoreMentoring === 1,
              featCsvImport: row.FeatCsvImport === 1,
              featMentorMapping: row.FeatMentorMapping === 1,
              featAttendance: row.FeatAttendance === 1,
              featEmailReminders: row.FeatEmailReminders === 1,
              featPrintRecords: row.FeatPrintRecords === 1,
              featReportsAnalytics: row.FeatReportsAnalytics === 1,
              featCustomBranding: row.FeatCustomBranding === 1,
            },
          };

          return prisma.subscriptionTerms.update({
            where: { TermID: term.TermID },
            data: {
              Snapshot: nextSnapshot as unknown as Prisma.InputJsonValue,
              UpdatedAt: now,
            },
          });
        })
      );
    }

    revalidatePath("/");
    revalidatePath("/super-admin/subscriptions");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/subscription");
    revalidatePath("/mentor", "layout");
    revalidatePath("/student", "layout");

    return NextResponse.json({
      plan: mapPlanRowToDTO(row),
      syncedActiveColleges: syncedTerms.length,
    });
  } catch (error) {
    console.error("Failed to update subscription plan:", error);
    return NextResponse.json(
      { error: "Failed to update subscription plan" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ sid: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sid } = await params;
    if (!isValidSID(sid, SchemaCodes.Plan)) {
      return NextResponse.json({ error: "Invalid plan identifier" }, { status: 400 });
    }

    const existing = await prisma.subscriptionPlans.findUnique({
      where: { PlanSID: sid },
      select: { PlanID: true, Name: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    await prisma.subscriptionPlans.delete({
      where: { PlanSID: sid },
    });

    revalidatePath("/");
    revalidatePath("/super-admin/subscriptions");

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Failed to delete subscription plan:", error);
    return NextResponse.json(
      { error: "Failed to delete subscription plan" },
      { status: 500 }
    );
  }
}
