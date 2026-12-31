import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { checkFeatureAccess } from "@/app/lib/planEntitlements";
import { checkDistributedRateLimit } from "@/app/lib/rateLimit";
import { checkContentLength, validateImageMagicBytes } from "@/app/lib/security";
import {
  PROFILE_IMAGES_BUCKET,
  buildCollegeLogoPath,
  createSignedProfileImageUrl,
  getSupabaseAdminClient,
  isSupabaseStorageConfigured,
} from "@/app/lib/supabaseStorage";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

export async function processCollegeLogoBuffer(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize(800, 240, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 90, alphaQuality: 95 })
    .toBuffer();
}

export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Admin access required" },
        { status: sessionUser ? 403 : 401 }
      );
    }

    const sizeCheck = checkContentLength(req, MAX_BYTES + 256 * 1024);
    if (!sizeCheck.ok) return sizeCheck.response;

    const rl = await checkDistributedRateLimit(
      `upload-logo:${sessionUser.UserID}`,
      20,
      15 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many logo uploads. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const access = await checkFeatureAccess(
      sessionUser.CollegeID,
      "featCustomBranding",
      "Personal / Custom College Branding"
    );
    if (!access.allowed) {
      return NextResponse.json(
        { success: false, message: access.message },
        { status: 403 }
      );
    }

    if (!isSupabaseStorageConfigured()) {
      return NextResponse.json(
        {
          success: false,
          message:
            "File storage is not configured. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
        },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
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

    const college = await prisma.colleges.findUnique({
      where: { CollegeID: sessionUser.CollegeID },
      select: { CollegeID: true, CollegeSID: true, LogoPath: true },
    });
    if (!college) {
      return NextResponse.json(
        { success: false, message: "College not found." },
        { status: 404 }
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
      console.error("College logo upload failed:", uploadError);
      return NextResponse.json(
        { success: false, message: "Failed to upload college logo." },
        { status: 500 }
      );
    }

    await prisma.colleges.update({
      where: { CollegeID: college.CollegeID },
      data: { LogoPath: nextPath },
    });

    if (college.LogoPath && college.LogoPath !== nextPath) {
      await supabase.storage
        .from(PROFILE_IMAGES_BUCKET)
        .remove([college.LogoPath])
        .catch(() => null);
    }

    const logoUrl = await createSignedProfileImageUrl(nextPath);

    revalidatePath("/admin", "layout");
    revalidatePath("/admin/settings");
    revalidatePath("/mentor", "layout");
    revalidatePath("/student", "layout");

    return NextResponse.json({
      success: true,
      message: "College logo updated successfully.",
      logoUrl,
    });
  } catch (err) {
    console.error("College logo upload error:", err);
    return NextResponse.json(
      { success: false, message: "Could not upload college logo." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.Role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Admin access required" },
        { status: sessionUser ? 403 : 401 }
      );
    }

    const college = await prisma.colleges.findUnique({
      where: { CollegeID: sessionUser.CollegeID },
      select: { CollegeID: true, LogoPath: true },
    });
    if (!college) {
      return NextResponse.json(
        { success: false, message: "College not found." },
        { status: 404 }
      );
    }

    if (college.LogoPath && isSupabaseStorageConfigured()) {
      const supabase = getSupabaseAdminClient();
      await supabase.storage
        .from(PROFILE_IMAGES_BUCKET)
        .remove([college.LogoPath])
        .catch(() => null);
    }

    await prisma.colleges.update({
      where: { CollegeID: college.CollegeID },
      data: { LogoPath: null },
    });

    revalidatePath("/admin", "layout");
    revalidatePath("/admin/settings");
    revalidatePath("/mentor", "layout");
    revalidatePath("/student", "layout");

    return NextResponse.json({
      success: true,
      message: "College logo removed.",
    });
  } catch (err) {
    console.error("College logo delete error:", err);
    return NextResponse.json(
      { success: false, message: "Could not remove college logo." },
      { status: 500 }
    );
  }
}
