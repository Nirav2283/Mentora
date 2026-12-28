import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/app/lib/prisma";
import { CollegeRegisterSchema, formatZodErrorMessage } from "@/app/lib/validation";
import { buildPlanSnapshot } from "@/app/lib/billingSchema";
import { mapPlanRowToDTO } from "@/app/lib/planSchema";
import {
  ActivityStatusIds,
  SchemaCodes,
  generateUniqueSID,
  signSetupAdminToken,
} from "@/app/lib/schemaCodes";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const validated = CollegeRegisterSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: formatZodErrorMessage(validated.error) || "Validation failed" },
        { status: 400 }
      );
    }

    const {
      CollegeName,
      ShortName,
      CollegeCode,
      InstitutionType,
      Website,
      Address,
      AddressLine1,
      AddressLine2,
      City,
      State,
      PinCode,
      Country,
      Email,
      Phone,
      PlanSID,
    } = validated.data;

    const normalizedEmail = Email.trim().toLowerCase();
    const normalizedCode = CollegeCode.trim().toUpperCase();
    const normalizedWebsite = Website
      ? /^https?:\/\//i.test(Website)
        ? Website
        : `https://${Website}`
      : null;

    const combinedAddress =
      Address ||
      [
        AddressLine1,
        AddressLine2,
        City,
        State && PinCode ? `${State} - ${PinCode}` : State || PinCode,
        Country || "India",
      ]
        .filter(Boolean)
        .join(", ") ||
      null;

    const exists = await prisma.colleges.findFirst({
      where: {
        OR: [
          { Email: normalizedEmail },
          { OfficialEmailNormalized: normalizedEmail },
          { CollegeCode: normalizedCode },
        ],
      },
    });

    if (exists) {
      const reasons = [];
      if (
        exists.Email?.toLowerCase() === normalizedEmail ||
        exists.OfficialEmailNormalized === normalizedEmail
      ) {
        reasons.push("This email is already registered");
      }
      if (exists.CollegeCode.toUpperCase() === normalizedCode) {
        reasons.push("This institution code is already in use");
      }
      return NextResponse.json(
        { error: reasons.join(". ") || "College already registered" },
        { status: 409 }
      );
    }

    // Resolve selected free/trial plan if provided (or default published TRY_FREE plan)
    const selectedPlanRow = PlanSID
      ? await prisma.subscriptionPlans.findFirst({
          where: { PlanSID, IsPublished: 1, CtaType: "TRY_FREE" },
        })
      : await prisma.subscriptionPlans.findFirst({
          where: { IsPublished: 1, CtaType: "TRY_FREE" },
          orderBy: [{ DisplayOrder: "asc" }, { PlanID: "asc" }],
        });

    const now = new Date();
    const trialEndsAt = new Date(now);
    trialEndsAt.setDate(trialEndsAt.getDate() + 30);

    const college = await prisma.$transaction(async (tx) => {
      const created = await tx.colleges.create({
        data: {
          CollegeSID: generateUniqueSID(SchemaCodes.College),
          CollegeName: CollegeName.trim(),
          ShortName: ShortName?.trim() || null,
          CollegeCode: normalizedCode,
          InstitutionType: InstitutionType?.trim() || null,
          Website: normalizedWebsite,
          Email: normalizedEmail,
          OfficialEmailNormalized: normalizedEmail,
          Address: combinedAddress,
          AddressLine1: AddressLine1?.trim() || null,
          AddressLine2: AddressLine2?.trim() || null,
          City: City?.trim() || null,
          State: State?.trim() || null,
          PinCode: PinCode?.trim() || null,
          Country: Country?.trim() || "India",
          Phone: Phone.trim(),
          SubscriptionStatus: selectedPlanRow ? "TRIAL" : "TRIAL",
          LifecycleStatus: "TRIAL",
          SubscriptionEndsAt: selectedPlanRow ? trialEndsAt : null,
          ActivityStatusID: ActivityStatusIds.ACTIVE,
        },
      });

      if (selectedPlanRow) {
        const dto = mapPlanRowToDTO(selectedPlanRow);
        const snap = buildPlanSnapshot(dto, "Monthly", 0);
        await tx.subscriptionTerms.create({
          data: {
            TermSID: generateUniqueSID(SchemaCodes.SubscriptionTerm),
            CollegeID: created.CollegeID,
            PlanCode: dto.PlanSID,
            Snapshot: snap as object,
            Status: "ACTIVE",
            StartsAt: now,
            EndsAt: trialEndsAt,
            ActivatedAt: now,
            UpdatedAt: now,
          },
        });
      }

      return created;
    });

    const setupToken = signSetupAdminToken(college.CollegeSID);

    (await cookies()).set("setup_admin_token", setupToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60,
    });

    return NextResponse.json({
      success: true,
      college: {
        CollegeSID: college.CollegeSID,
        CollegeName: college.CollegeName,
        CollegeCode: college.CollegeCode,
      },
    });
  } catch (err) {
    console.error("College registration failed:", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    message: "API is working",
  });
}
