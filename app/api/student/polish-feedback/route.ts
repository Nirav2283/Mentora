import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText } from "ai";
import { z } from "zod";
import { getSessionUser } from "@/app/lib/auth";
import { checkFeatureAccess } from "@/app/lib/planEntitlements";
import { checkDistributedRateLimit } from "@/app/lib/rateLimit";
import { DESCRIPTION_MAX_LENGTH, formatZodErrorMessage } from "@/app/lib/validation";

export const maxDuration = 20;

const StudentPolishSchema = z.object({
  text: z
    .string()
    .trim()
    .min(3, "Please type a few words first before making it constructive.")
    .max(
      DESCRIPTION_MAX_LENGTH,
      `Feedback must not exceed ${DESCRIPTION_MAX_LENGTH} characters.`
    ),
  rating: z.number().int().min(1).max(5).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }
    if (user.Role !== "STUDENT" || !user.CollegeID) {
      return Response.json(
        { success: false, message: "Forbidden: Student access required" },
        { status: 403 }
      );
    }

    const polishCheck = await checkFeatureAccess(
      user.CollegeID,
      "aiFeedbackPolish",
      "AI Feedback Polish"
    );
    if (!polishCheck.allowed) {
      // Do not expose plan names, billing status, or upgrade prompts to students.
      return Response.json(
        {
          success: false,
          message: "This assistant feature is not enabled for your college account.",
        },
        { status: 403 }
      );
    }

    const rl = await checkDistributedRateLimit(
      `student-polish-feedback:${user.UserID}`,
      20,
      15 * 60 * 1000
    );
    if (!rl.allowed) {
      return Response.json(
        {
          success: false,
          message: "Too many rewrite requests. Please wait a few minutes.",
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = StudentPolishSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { success: false, message: formatZodErrorMessage(parsed.error) },
        { status: 400 }
      );
    }

    const apiKey =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return Response.json(
        {
          success: false,
          message: "AI assistant is temporarily unavailable. Please try again later.",
        },
        { status: 503 }
      );
    }

    const { text, rating } = parsed.data;
    const google = createGoogleGenerativeAI({ apiKey });

    const systemPrompt = `You help college students rewrite rough, blunt, or frustrated mentoring session feedback into clear, respectful, and constructive feedback for their faculty mentor.
Rules:
- Keep the student's real opinion, praise, or genuine concern intact without softening away real issues.
- Do not invent any new facts, events, dates, or promises.
- Replace rude, shaming, aggressive, or overly vague wording with polite, specific, and actionable language.
- Write in first person ("I felt...", "I would appreciate...").
- Keep it concise: 2-3 sentences maximum.
- Output ONLY the rewritten feedback text (no quotes, no markdown, no labels).`;

    const userPrompt = rating
      ? `Selected rating: ${rating}/5\nOriginal student feedback:\n${text}`
      : `Original student feedback:\n${text}`;

    const result = await generateText({
      model: google("gemini-3.5-flash-lite"),
      system: systemPrompt,
      prompt: userPrompt,
    });

    const polishedText = result.text.trim().slice(0, DESCRIPTION_MAX_LENGTH);
    if (!polishedText) {
      return Response.json(
        {
          success: false,
          message: "Could not rewrite your feedback right now. Please try again.",
        },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      polishedText,
    });
  } catch (err) {
    console.error("Failed to polish student feedback:", err);
    return Response.json(
      {
        success: false,
        message: "Unable to rewrite feedback right now. Please try again.",
      },
      { status: 500 }
    );
  }
}
