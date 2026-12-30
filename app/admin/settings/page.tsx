import { redirect } from "next/navigation";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { getCollegeEntitlements } from "@/app/lib/planEntitlements";
import { getCollegeLookupOptions } from "@/app/lib/collegeLookups";
import { createSignedProfileImageUrl } from "@/app/lib/supabaseStorage";
import { AdminSettingsClient } from "./AdminSettingsClient";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.Role !== "ADMIN") {
    redirect("/login");
  }

  const collegeId = sessionUser.CollegeID;

  const [
    college,
    settings,
    profileImageUrl,
    entitlements,
    lookups,
    passwordRow,
    studentsCount,
    mentorsCount,
    assignmentsCount,
    sessionsCount,
  ] = await Promise.all([
    prisma.colleges.findUnique({
      where: { CollegeID: collegeId },
      select: {
        CollegeName: true,
        ShortName: true,
        CollegeCode: true,
        InstitutionType: true,
        UniversityTypeID: true,
        UniversityType: { select: { TypeName: true } },
        Website: true,
        Email: true,
        Phone: true,
        AddressLine1: true,
        AddressLine2: true,
        City: true,
        State: true,
        StateID: true,
        StateRef: { select: { StateName: true } },
        PinCode: true,
        Country: true,
        LogoPath: true,
      },
    }),
    prisma.collegeSettings
      .findUnique({ where: { CollegeID: collegeId } })
      .catch(() => null),
    createSignedProfileImageUrl(sessionUser.ProfileImagePath),
    getCollegeEntitlements(collegeId),
    getCollegeLookupOptions(),
    prisma.userPasswords.findUnique({
      where: { UserID: sessionUser.UserID },
      select: { UserPasswordID: true },
    }),
    prisma.students.count({ where: { CollegeID: collegeId } }),
    prisma.mentors.count({ where: { CollegeID: collegeId } }),
    prisma.studentMentors.count({ where: { CollegeID: collegeId } }),
    prisma.mentoringSessions.count({ where: { StudentMentor: { CollegeID: collegeId } } }),
  ]);

  const canUseCustomBranding = entitlements.features.featCustomBranding;
  const collegeLogoUrl = canUseCustomBranding
    ? await createSignedProfileImageUrl(college?.LogoPath)
    : null;

  return (
    <AdminSettingsClient
      institution={{
        collegeName: college?.CollegeName || "",
        shortName: college?.ShortName || "",
        collegeCode: college?.CollegeCode || "",
        institutionType:
          college?.UniversityType?.TypeName || college?.InstitutionType || "",
        universityTypeId: college?.UniversityTypeID ?? null,
        website: college?.Website || "",
        email: college?.Email || "",
        phone: college?.Phone || "",
        addressLine1: college?.AddressLine1 || "",
        addressLine2: college?.AddressLine2 || "",
        city: college?.City || "",
        state: college?.StateRef?.StateName || college?.State || "Gujarat",
        stateId: college?.StateID ?? null,
        pinCode: college?.PinCode || "",
        country: college?.Country || "India",
        logoUrl: collegeLogoUrl,
      }}
      account={{
        userSid: sessionUser.UserSID,
        name: sessionUser.Name,
        email: sessionUser.Email,
        mobileNo: sessionUser.MobileNo || "",
        profileImageUrl,
        hasPassword: Boolean(passwordRow),
      }}
      preferences={{
        academicYear: settings?.AcademicYear || "2026-27",
        semesterCycle: settings?.SemesterCycle === "Even" ? "Even" : "Odd",
        maxSemester: settings?.MaxSemester ?? 8,
        mentoringFrequencyDays: settings?.MentoringFrequencyDays ?? 30,
        attendanceThresholdPct: settings?.AttendanceThresholdPct ?? 75,
        highStressAlertEnabled: (settings?.HighStressAlertEnabled ?? 1) === 1,
        defaultWhatsappLanguage:
          settings?.DefaultWhatsappLanguage === "Hindi" ||
          settings?.DefaultWhatsappLanguage === "Gujarati"
            ? settings.DefaultWhatsappLanguage
            : "English",
        emailRemindersEnabled: (settings?.EmailRemindersEnabled ?? 1) === 1,
        reminderLeadDays: settings?.ReminderLeadDays ?? 2,
        sendWelcomeEmailOnAdd: (settings?.SendWelcomeEmailOnAdd ?? 0) === 1,
        replyToEmail: settings?.ReplyToEmail || "",
        emailSignature: settings?.EmailSignature || "",
        legalBillingName: settings?.LegalBillingName || "",
        billingEmail: settings?.BillingEmail || "",
        gstin: settings?.Gstin || "",
        billingAddress: settings?.BillingAddress || "",
        billingState: settings?.BillingState || "",
        billingPinCode: settings?.BillingPinCode || "",
      }}
      entitlements={{
        planName: entitlements.planName,
        canUseCustomBranding,
        canUseWhatsapp: entitlements.features.aiWhatsappUpdates,
        canUseEmailReminders: entitlements.features.featEmailReminders,
      }}
      counts={{
        students: studentsCount,
        mentors: mentorsCount,
        assignments: assignmentsCount,
        sessions: sessionsCount,
      }}
      universityTypes={lookups.universityTypes}
      states={lookups.states}
    />
  );
}
