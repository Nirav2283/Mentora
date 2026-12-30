import { cookies } from "next/headers";
import { getSessionUser, isCollegeAccessBlocked } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { prisma } from "@/app/lib/prisma";
import { hashToken } from "@/app/lib/schemaCodes";
import type { PlanSnapshotData } from "@/app/lib/billingSchema";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import { redirect } from "next/navigation";
import AdminLayoutClient from "./AdminLayoutClient";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();

  if (!sessionUser) {
    redirect("/login");
  }

  if (sessionUser.Role !== "ADMIN") {
    if (sessionUser.Role === "STUDENT") {
      redirect("/student/dashboard");
    } else if (sessionUser.Role === "MENTOR") {
      redirect("/mentor/dashboard");
    } else {
      redirect("/login");
    }
  }

  const rawSessionToken = (await cookies()).get("session")?.value || null;

  const [
    entitlements,
    freshCollege,
    profileImageUrl,
    lastTerm,
    lastOrder,
    currentSession,
  ] = await Promise.all([
    getCollegeEntitlements(sessionUser.CollegeID),
    prisma.colleges.findUnique({
      where: { CollegeID: sessionUser.CollegeID },
      select: {
        CollegeName: true,
        CollegeCode: true,
        LogoPath: true,
        ActivityStatusID: true,
        SubscriptionStatus: true,
        SubscriptionEndsAt: true,
      },
    }),
    createSignedProfileImageUrl(sessionUser.ProfileImagePath),
    prisma.subscriptionTerms.findFirst({
      where: { CollegeID: sessionUser.CollegeID },
      orderBy: [{ EndsAt: "desc" }, { CreatedAt: "desc" }],
      select: {
        Status: true,
        StartsAt: true,
        EndsAt: true,
        Snapshot: true,
        SourceOrderID: true,
      },
    }),
    prisma.billingOrders.findFirst({
      where: { CollegeID: sessionUser.CollegeID },
      orderBy: { CreatedAt: "desc" },
      select: {
        InvoiceNumber: true,
        AmountDueMinor: true,
        TermStartsAt: true,
        TermEndsAt: true,
        PlanSnapshot: true,
      },
    }),
    rawSessionToken
      ? prisma.userSessions.findFirst({
          where: {
            TokenHash: hashToken(rawSessionToken),
            RevokedAt: null,
          },
          select: { SessionSID: true },
        })
      : Promise.resolve(null),
  ]);

  const collegeName =
    freshCollege?.CollegeName ||
    sessionUser.college?.CollegeName ||
    "Unknown College";
  const subscriptionStatus =
    freshCollege?.SubscriptionStatus ||
    sessionUser.college?.SubscriptionStatus ||
    "ACTIVE";

  const now = new Date();
  const isBlocked = isCollegeAccessBlocked(freshCollege || sessionUser.college);
  const collegeEndExpired = Boolean(
    freshCollege?.SubscriptionEndsAt &&
      new Date(freshCollege.SubscriptionEndsAt) <= now
  );
  const lastTermExpired = Boolean(
    lastTerm && (lastTerm.Status === "EXPIRED" || new Date(lastTerm.EndsAt) <= now)
  );
  const isCancelled = subscriptionStatus === "CANCELLED";
  const isSuspendedStatus = subscriptionStatus === "SUSPENDED";
  const isPlanExpired =
    isBlocked ||
    isCancelled ||
    isSuspendedStatus ||
    (!entitlements.hasActivePlan &&
      (subscriptionStatus === "EXPIRED" || collegeEndExpired || lastTermExpired));

  const effectiveStatus = isCancelled
    ? "CANCELLED"
    : isSuspendedStatus
      ? "SUSPENDED"
      : "EXPIRED";

  const lastSnap = (lastTerm?.Snapshot ||
    lastOrder?.PlanSnapshot ||
    null) as unknown as Partial<PlanSnapshotData> | null;
  const expiredPlanInfo = {
    isExpired: isPlanExpired,
    collegeName,
    collegeCode: freshCollege?.CollegeCode || null,
    planName: lastSnap?.planName || null,
    billingCycle: lastSnap?.billingCycle || null,
    startsAt:
      lastTerm?.StartsAt?.toISOString() ||
      lastOrder?.TermStartsAt?.toISOString() ||
      null,
    endsAt:
      lastTerm?.EndsAt?.toISOString() ||
      freshCollege?.SubscriptionEndsAt?.toISOString() ||
      lastOrder?.TermEndsAt?.toISOString() ||
      null,
    invoiceNumber: lastOrder?.InvoiceNumber || null,
    amountInr:
      lastSnap?.negotiatedPriceInr !== undefined
        ? Math.round(Number(lastSnap.negotiatedPriceInr))
        : lastOrder
          ? Math.round(lastOrder.AmountDueMinor / 100)
          : null,
    status: effectiveStatus,
    counts: {
      students: entitlements.usage.students,
      mentors: entitlements.usage.mentors,
      departments: entitlements.usage.departments,
    },
  };

  const collegeLogoUrl = entitlements.features.featCustomBranding
    ? await createSignedProfileImageUrl(freshCollege?.LogoPath)
    : null;

  const user = {
    name: sessionUser.Name,
    email: sessionUser.Email,
    collegeName,
    collegeLogoUrl,
    subscriptionStatus,
    isSuspended: isBlocked,
    profileImageUrl,
  };

  return (
    <AdminLayoutClient
      user={user}
      entitlements={entitlements}
      sessionSid={currentSession?.SessionSID ?? null}
      expiredPlanInfo={expiredPlanInfo}
    >
      {children}
    </AdminLayoutClient>
  );
}
