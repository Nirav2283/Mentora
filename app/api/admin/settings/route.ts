import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";

const institutionSchema = z.object({
  section: z.literal("institution"),
  collegeName: z.string().trim().min(3, "College name must be at least 3 characters").max(180),
  shortName: z.string().trim().max(60).optional().nullable(),
  institutionType: z.string().trim().max(80).optional().nullable(),
  universityTypeId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().int().positive().optional().nullable()
  ),
  website: z
    .string()
    .trim()
    .max(255)
    .optional()
    .nullable()
    .refine(
      (v) => !v || /^https?:\/\/.+/i.test(v) || /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(v),
      "Enter a valid website URL"
    ),
  email: z.string().trim().email("Enter a valid official college email").max(160),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{10}$/.test(v.replace(/\D/g, "")), "Enter a valid 10-digit phone number"),
  addressLine1: z.string().trim().max(200).optional().nullable(),
  addressLine2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
  state: z.string().trim().max(100).optional().nullable(),
  stateId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().int().positive().optional().nullable()
  ),
  pinCode: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{6}$/.test(v), "Enter a valid 6-digit PIN code"),
  country: z.string().trim().max(80).optional().nullable(),
});

const accountSchema = z.object({
  section: z.literal("account"),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Enter a valid email address").max(255),
  mobileNo: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{10}$/.test(v.replace(/\D/g, "")), "Enter a valid 10-digit mobile number"),
});

const academicSchema = z.object({
  section: z.literal("academic"),
  academicYear: z.string().trim().min(4, "Academic year is required").max(20),
  semesterCycle: z.enum(["Odd", "Even"]),
  maxSemester: z.coerce.number().int().min(1).max(12),
  mentoringFrequencyDays: z.coerce.number().int().min(7).max(180),
  attendanceThresholdPct: z.coerce.number().int().min(1).max(100),
  highStressAlertEnabled: z.boolean(),
  defaultWhatsappLanguage: z.enum(["English", "Hindi", "Gujarati"]),
});

const notificationsSchema = z.object({
  section: z.literal("notifications"),
  emailRemindersEnabled: z.boolean(),
  reminderLeadDays: z.coerce.number().int().min(0).max(14),
  sendWelcomeEmailOnAdd: z.boolean(),
  replyToEmail: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid reply-to email"),
  emailSignature: z.string().trim().max(500).optional().nullable(),
});

const billingSchema = z.object({
  section: z.literal("billing"),
  legalBillingName: z.string().trim().max(180).optional().nullable(),
  billingEmail: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid billing email"),
  gstin: z
    .string()
    .trim()
    .max(20)
    .optional()
    .nullable()
    .refine(
      (v) => !v || /^[0-9A-Z]{15}$/i.test(v),
      "GSTIN must be 15 alphanumeric characters"
    ),
  billingAddress: z.string().trim().max(300).optional().nullable(),
  billingState: z.string().trim().max(100).optional().nullable(),
  billingPinCode: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{6}$/.test(v), "Enter a valid 6-digit PIN code"),
});

const settingsPatchSchema = z.discriminatedUnion("section", [
  institutionSchema,
  accountSchema,
  academicSchema,
  notificationsSchema,
  billingSchema,
]);

export async function PATCH(req: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Admin access required" },
        { status: sessionUser ? 403 : 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = settingsPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Invalid settings data",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const collegeId = sessionUser.CollegeID;

    if (data.section === "institution") {
      const normalizedEmail = data.email.toLowerCase();
      const normalizedPhone = data.phone ? data.phone.replace(/\D/g, "") : null;
      const normalizedWebsite = data.website
        ? /^https?:\/\//i.test(data.website)
          ? data.website
          : `https://${data.website}`
        : null;

      let resolvedUniversityTypeId: number | null = null;
      let resolvedInstitutionTypeName: string | null =
        data.institutionType?.trim() || null;
      if (data.universityTypeId) {
        const ut = await prisma.universityTypes
          .findUnique({
            where: { UniversityTypeID: data.universityTypeId },
            select: { UniversityTypeID: true, TypeName: true },
          })
          .catch(() => null);
        if (ut) {
          resolvedUniversityTypeId = ut.UniversityTypeID;
          resolvedInstitutionTypeName = ut.TypeName;
        }
      }

      let resolvedStateId: number | null = null;
      let resolvedStateName: string | null = data.state?.trim() || null;
      if (data.stateId) {
        const st = await prisma.states
          .findUnique({
            where: { StateID: data.stateId },
            select: { StateID: true, StateName: true },
          })
          .catch(() => null);
        if (st) {
          resolvedStateId = st.StateID;
          resolvedStateName = st.StateName;
        }
      }

      const combinedAddress =
        [
          data.addressLine1?.trim(),
          data.addressLine2?.trim(),
          data.city?.trim(),
          resolvedStateName && data.pinCode?.trim()
            ? `${resolvedStateName} - ${data.pinCode.trim()}`
            : resolvedStateName || data.pinCode?.trim(),
          data.country?.trim() || "India",
        ]
          .filter(Boolean)
          .join(", ") || null;

      await prisma.colleges.update({
        where: { CollegeID: collegeId },
        data: {
          CollegeName: data.collegeName,
          ShortName: data.shortName?.trim() || null,
          InstitutionType: resolvedInstitutionTypeName,
          UniversityTypeID: resolvedUniversityTypeId,
          Website: normalizedWebsite,
          Email: normalizedEmail,
          OfficialEmailNormalized: normalizedEmail,
          Phone: normalizedPhone,
          Address: combinedAddress,
          AddressLine1: data.addressLine1?.trim() || null,
          AddressLine2: data.addressLine2?.trim() || null,
          City: data.city?.trim() || null,
          State: resolvedStateName,
          StateID: resolvedStateId,
          PinCode: data.pinCode?.trim() || null,
          Country: data.country?.trim() || "India",
        },
      });

      revalidatePath("/admin", "layout");
      revalidatePath("/admin/settings");
      revalidatePath("/mentor", "layout");
      revalidatePath("/student", "layout");

      return NextResponse.json({
        success: true,
        message: "Institution profile updated.",
      });
    }

    if (data.section === "account") {
      const normalizedEmail = data.email.toLowerCase();
      if (normalizedEmail !== sessionUser.Email.toLowerCase()) {
        const conflict = await prisma.users.findFirst({
          where: {
            Email: normalizedEmail,
            NOT: { UserID: sessionUser.UserID },
          },
          select: { UserID: true },
        });
        if (conflict) {
          return NextResponse.json(
            { success: false, message: "That email is already in use by another account." },
            { status: 409 }
          );
        }
      }

      await prisma.users.update({
        where: { UserID: sessionUser.UserID },
        data: {
          Name: data.name,
          Email: normalizedEmail,
          MobileNo: data.mobileNo ? data.mobileNo.replace(/\D/g, "") : null,
        },
      });

      revalidatePath("/admin", "layout");
      revalidatePath("/admin/settings");

      return NextResponse.json({
        success: true,
        message: "Account profile updated.",
      });
    }

    if (data.section === "academic") {
      await prisma.collegeSettings.upsert({
        where: { CollegeID: collegeId },
        create: {
          CollegeID: collegeId,
          AcademicYear: data.academicYear,
          SemesterCycle: data.semesterCycle,
          MaxSemester: data.maxSemester,
          MentoringFrequencyDays: data.mentoringFrequencyDays,
          AttendanceThresholdPct: data.attendanceThresholdPct,
          HighStressAlertEnabled: data.highStressAlertEnabled ? 1 : 0,
          DefaultWhatsappLanguage: data.defaultWhatsappLanguage,
        },
        update: {
          AcademicYear: data.academicYear,
          SemesterCycle: data.semesterCycle,
          MaxSemester: data.maxSemester,
          MentoringFrequencyDays: data.mentoringFrequencyDays,
          AttendanceThresholdPct: data.attendanceThresholdPct,
          HighStressAlertEnabled: data.highStressAlertEnabled ? 1 : 0,
          DefaultWhatsappLanguage: data.defaultWhatsappLanguage,
        },
      });

      revalidatePath("/admin/settings");
      return NextResponse.json({
        success: true,
        message: "Academic & mentoring defaults saved.",
      });
    }

    if (data.section === "notifications") {
      await prisma.collegeSettings.upsert({
        where: { CollegeID: collegeId },
        create: {
          CollegeID: collegeId,
          EmailRemindersEnabled: data.emailRemindersEnabled ? 1 : 0,
          ReminderLeadDays: data.reminderLeadDays,
          SendWelcomeEmailOnAdd: data.sendWelcomeEmailOnAdd ? 1 : 0,
          ReplyToEmail: data.replyToEmail?.trim() || null,
          EmailSignature: data.emailSignature?.trim() || null,
        },
        update: {
          EmailRemindersEnabled: data.emailRemindersEnabled ? 1 : 0,
          ReminderLeadDays: data.reminderLeadDays,
          SendWelcomeEmailOnAdd: data.sendWelcomeEmailOnAdd ? 1 : 0,
          ReplyToEmail: data.replyToEmail?.trim() || null,
          EmailSignature: data.emailSignature?.trim() || null,
        },
      });

      revalidatePath("/admin/settings");
      return NextResponse.json({
        success: true,
        message: "Notification preferences saved.",
      });
    }

    // billing section
    await prisma.collegeSettings.upsert({
      where: { CollegeID: collegeId },
      create: {
        CollegeID: collegeId,
        LegalBillingName: data.legalBillingName?.trim() || null,
        BillingEmail: data.billingEmail?.trim().toLowerCase() || null,
        Gstin: data.gstin?.trim().toUpperCase() || null,
        BillingAddress: data.billingAddress?.trim() || null,
        BillingState: data.billingState?.trim() || null,
        BillingPinCode: data.billingPinCode?.trim() || null,
      },
      update: {
        LegalBillingName: data.legalBillingName?.trim() || null,
        BillingEmail: data.billingEmail?.trim().toLowerCase() || null,
        Gstin: data.gstin?.trim().toUpperCase() || null,
        BillingAddress: data.billingAddress?.trim() || null,
        BillingState: data.billingState?.trim() || null,
        BillingPinCode: data.billingPinCode?.trim() || null,
      },
    });

    revalidatePath("/admin/settings");
    return NextResponse.json({
      success: true,
      message: "Billing & tax details saved.",
    });
  } catch (err) {
    console.error("Failed to update admin settings:", err);
    return NextResponse.json(
      { success: false, message: "Could not save settings. Make sure the CollegeSettings table migration has been run." },
      { status: 500 }
    );
  }
}
