import { redirect } from "next/navigation";
import { getSessionUser } from "@/app/lib/auth";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { FeatureLockedNotice } from "@/app/components/LimitReachedModal";
import BatchPromoteClient from "./BatchPromoteClient";

export default async function BatchPromotePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.Role !== "ADMIN") {
    redirect(
      user.Role === "MENTOR" ? "/mentor/dashboard" : "/student/dashboard",
    );
  }

  const entitlements = await getCollegeEntitlements(user.CollegeID);
  if (!entitlements.features.featMentorMapping) {
    return (
      <FeatureLockedNotice
        featureName="Batch Promotion"
        planName={entitlements.planName}
        hasActivePlan={entitlements.hasActivePlan}
      />
    );
  }

  return <BatchPromoteClient />;
}
