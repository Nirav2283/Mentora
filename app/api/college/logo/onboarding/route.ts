import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { checkFeatureAccess } from "@/app/lib/planEntitlements";
import { verifySetupAdminToken } from "@/app/lib/schemaCodes";
import { checkDistributedRateLimit, getClientIp } from "@/app/lib/rateLimit";
import { checkContentLength, validateImageMagicBytes } from "@/app/lib/security";
import {
  PROFILE_IMAGES_BUCKET,
  buildCollegeLogoPath,
  getSupabaseAdminClient,
  isSupabaseStorageConfigured,
} from "@/app/lib/supabaseStorage";
import { processCollegeLogoBuffer } from "../route";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Allows uploading a college logo during /register onboarding using the
 * signed HttpOnly `setup_admin_token` cookie (before the admin signs in).
 */
export async function POST(req: Request) {
  try {
    const sizeCheck = checkContentLength(req, MAX_BYTES + 256 * 1024);
    if (!sizeCheck.ok) return sizeCheck.response;

    const ip = getClientIp(req);
    const rl = await checkDistributedRateLimit(`upload-logo-onboard:${ip}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many upload attempts. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const formData = await req.formData();
    const collegeSid = String(formData.get("collegeSid") ?? "").trim();
    const file = formData.get("file");

    const cookieStore = await cookies();
    const setupToken = cookieStore.get("setup_admin_token")?.value;
    if (!collegeSid || !setupToken || !verifySetupAdminToken(setupToken, collegeSid)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized onboarding session." },
        { status: 403 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, message: "Please select a logo image file." },
        { status: 400 }
      );
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { success: false, message: "Only PNG, JPG, and WebP images are supported." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { success: false, message: "Logo file size must not exceed 4 MB." },
        { status: 400 }
      );
    }
    if (!isSupabaseStorageConfigured()) {
      return NextResponse.json(
        { success: false, message: "Storage is not configured." },
        { status: 503 }
      );
    }

    const college = await prisma.colleges.findUnique({
      where: { CollegeSID: collegeSid },
      select: { CollegeID: true, CollegeSID: true },
    });
    if (!college) {
      return NextResponse.json(
        { success: false, message: "College not found." },
        { status: 404 }
      );
    }

    const access = await checkFeatureAccess(
      college.CollegeID,
      "featCustomBranding",
      "Personal / Custom College Branding"
    );
    if (!access.allowed) {
      return NextResponse.json(
        { success: false, message: access.message },
        { status: 403 }
      );
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const magicCheck = validateImageMagicBytes(rawBuffer, file.type);
    if (!magicCheck.valid) {
      return NextResponse.json(
        { success: false, message: magicCheck.reason },
        { status: 400 }
      );
    }
    const processed = await processCollegeLogoBuffer(rawBuffer);
    const nextPath = buildCollegeLogoPath(college.CollegeSID);

    const supabase = getSupabaseAdminClient();
    const { error: uploadError } = await supabase.storage
      .from(PROFILE_IMAGES_BUCKET)
      .upload(nextPath, processed, {
        contentType: "image/webp",
        upsert: false,
      });

    if (uploadError) {
      console.error("Onboarding college logo upload failed:", uploadError);
      return NextResponse.json(
        { success: false, message: "Failed to upload college logo." },
        { status: 500 }
      );
    }

    await prisma.colleges.update({
      where: { CollegeID: college.CollegeID },
      data: { LogoPath: nextPath },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Onboarding college logo error:", err);
    return NextResponse.json(
      { success: false, message: "Could not upload college logo." },
      { status: 500 }
    );
  }
}
