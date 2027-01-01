import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { FeatureLockedNotice } from "@/app/components/LimitReachedModal";
import { MentorAnnouncementsClient } from "./MentorAnnouncementsClient";

export const dynamic = "force-dynamic";

export default async function MentorAnnouncementsPage() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.Role !== "MENTOR") {
    redirect("/login");
  }

  const entitlements = await getCollegeEntitlements(sessionUser.CollegeID);
  if (!entitlements.features.featEmailReminders) {
    return (
      <FeatureLockedNotice
        featureName="Mentee Announcements"
        planName={entitlements.planName}
        hasActivePlan={entitlements.hasActivePlan}
        showUpgradeLink={false}
      />
    );
  }

  return <MentorAnnouncementsClient />;
}
