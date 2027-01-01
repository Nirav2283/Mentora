"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, Sparkles, Star, Undo2 } from "lucide-react";
import { Card, CardContent } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { Textarea } from "@/app/components/ui/textarea";
import { Badge } from "@/app/components/ui/badge";
import { toast } from "sonner";
import { trackedFetch } from "@/app/lib/trackedFetch";
import { useNavProgress } from "@/app/components/NavigationProgress";
import {
  DESCRIPTION_MAX_LENGTH,
  StudentFeedbackSchema,
  formatZodErrorMessage,
} from "@/app/lib/validation";

const STAR_LEVELS = [
  {
    value: 1,
    label: "Poor",
    hint: "Did not address my questions or concerns.",
  },
  {
    value: 2,
    label: "Fair",
    hint: "Somewhat helpful, but could be much better.",
  },
  {
    value: 3,
    label: "Good",
    hint: "Helpful overall and covered key topics.",
  },
  {
    value: 4,
    label: "Very Good",
    hint: "Clear guidance and practical next steps.",
  },
  {
    value: 5,
    label: "Excellent",
    hint: "Outstanding support, clarity, and follow-up.",
  },
] as const;

const QUICK_PROMPTS = [
  "Clear guidance",
  "Helpful action plan",
  "Comfortable discussion",
  "Need more time for doubts",
  "Follow-up appreciated",
];

export default function FeedbackFormClient({
  sessionSid,
  canMakeConstructive = false,
}: {
  sessionSid: string;
  canMakeConstructive?: boolean;
}) {
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comments, setComments] = useState("");
  const [originalComments, setOriginalComments] = useState<string | null>(null);
  const [isPolishing, setIsPolishing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const router = useRouter();
  const { navigate } = useNavProgress();

  const handleMakeConstructive = async () => {
    setCommentError(null);
    const trimmed = comments.trim();
    if (trimmed.length < 3) {
      const msg = "Please write a few words first before using Make Constructive.";
      setCommentError(msg);
      toast.error(msg);
      return;
    }

    setIsPolishing(true);
    try {
      const res = await trackedFetch("/api/student/polish-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          ...(rating >= 1 && rating <= 5 ? { rating } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.polishedText) {
        const msg =
          data?.message || "Could not rewrite feedback right now. Please try again.";
        toast.error(msg);
        return;
      }

      setOriginalComments(comments);
      setComments(String(data.polishedText));
      toast.success("Feedback rewritten to be clearer and more constructive.");
    } catch {
      toast.error("Network error while rewriting feedback.");
    } finally {
      setIsPolishing(false);
    }
  };

  const handleUndoPolish = () => {
    if (originalComments === null) return;
    setComments(originalComments);
    setOriginalComments(null);
    toast.info("Restored your original wording.");
  };

  const activeRating = hoveredRating || rating;
  const activeMeta = STAR_LEVELS.find((s) => s.value === activeRating) ?? null;
  const selectedMeta = STAR_LEVELS.find((s) => s.value === rating) ?? null;

  const appendPrompt = (prompt: string) => {
    setCommentError(null);
    setComments((prev) => {
      const trimmed = prev.trim();
      if (trimmed.toLowerCase().includes(prompt.toLowerCase())) {
        return prev;
      }
      const next = trimmed ? `${trimmed}. ${prompt}` : `${prompt}.`;
      return next.slice(0, DESCRIPTION_MAX_LENGTH);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRatingError(null);
    setCommentError(null);

    if (rating < 1 || rating > 5) {
      const msg = "Please choose a rating between 1 and 5 stars.";
      setRatingError(msg);
      toast.error(msg);
      return;
    }

    const parsed = StudentFeedbackSchema.safeParse({
      sessionSid,
      rating,
      comments,
    });
    if (!parsed.success) {
      const msg = formatZodErrorMessage(parsed.error);
      setCommentError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await trackedFetch("/api/student/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message || "Failed to submit feedback");
      }

      toast.success("Feedback submitted successfully!");
      navigate(`/student/mentoringhistory/${sessionSid}`);
      router.refresh();
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : "An unexpected error occurred.";
      setCommentError(errMsg);
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const charPct = Math.min(100, (comments.length / DESCRIPTION_MAX_LENGTH) * 100);

  return (
    <Card className="overflow-hidden">
      <form noValidate onSubmit={handleSubmit}>
        <CardContent className="p-6 sm:p-8 space-y-8">
          {/* Star Rating Section */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <label className="text-foreground text-base font-bold">
                  Overall Satisfaction
                  <span className="text-red-500 ml-0.5" aria-hidden="true">
                    *
                  </span>
                </label>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  How helpful was this mentoring session?
                </p>
              </div>
              {activeMeta && (
                <Badge
                  variant={
                    activeMeta.value >= 4
                      ? "success"
                      : activeMeta.value === 3
                        ? "secondary"
                        : "warning"
                  }
                  className="text-xs"
                >
                  {activeMeta.value}/5 · {activeMeta.label}
                </Badge>
              )}
            </div>

            <div
              className="grid grid-cols-5 gap-2 sm:gap-3"
              role="group"
              aria-label="Session rating"
              onMouseLeave={() => setHoveredRating(0)}
            >
              {STAR_LEVELS.map((level) => {
                const isLit = activeRating >= level.value;
                const isSelected = rating === level.value;
                return (
                  <button
                    key={level.value}
                    type="button"
                    onClick={() => {
                      setRating(level.value);
                      setRatingError(null);
                    }}
                    onMouseEnter={() => setHoveredRating(level.value)}
                    onFocus={() => setHoveredRating(level.value)}
                    onBlur={() => setHoveredRating(0)}
                    aria-label={`Rate ${level.value} out of 5: ${level.label}`}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3.5 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-ring ${
                      isSelected
                        ? "border-primary bg-primary/10 shadow-xs"
                        : isLit
                          ? "border-primary/40 bg-primary/5"
                          : "border-border bg-card hover:bg-muted/60"
                    }`}
                  >
                    <Star
                      className={`size-6 sm:size-7 transition-transform ${
                        isLit
                          ? "text-primary fill-primary scale-105"
                          : "text-muted-foreground/35"
                      }`}
                    />
                    <span
                      className={`text-[10px] sm:text-[11px] font-semibold leading-tight text-center ${
                        isLit ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {level.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="min-h-[18px]">
              {ratingError ? (
                <p className="text-xs font-medium text-destructive">
                  {ratingError}
                </p>
              ) : (activeMeta || selectedMeta) ? (
                <p className="text-xs text-muted-foreground">
                  {(activeMeta || selectedMeta)?.hint}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Select a star rating above to continue.
                </p>
              )}
            </div>
          </section>

          <div className="h-px bg-border" />

          {/* Comments Section */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div className="space-y-1">
                <label
                  htmlFor="feedback-comments"
                  className="text-foreground text-base font-bold"
                >
                  Comments &amp; Suggestions
                  <span className="text-red-500 ml-0.5" aria-hidden="true">
                    *
                  </span>
                </label>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Share what went well or what you&apos;d like to cover next time.
                </p>
              </div>
              <span className="text-xs text-muted-foreground font-mono shrink-0">
                {comments.length}/{DESCRIPTION_MAX_LENGTH}
              </span>
            </div>

            {/* Optional Quick Starter Chips + AI Make Constructive */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground mr-1">
                  Quick add:
                </span>
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => appendPrompt(prompt)}
                    disabled={isPolishing || isSubmitting}
                    className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                  >
                    + {prompt}
                  </button>
                ))}
              </div>

              {canMakeConstructive && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {originalComments !== null && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleUndoPolish}
                      disabled={isPolishing || isSubmitting}
                      className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <Undo2 className="size-3.5" />
                      Undo
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleMakeConstructive}
                    disabled={isPolishing || isSubmitting || comments.trim().length < 3}
                    className="h-8 gap-1.5 text-xs border-primary/40 text-foreground hover:bg-primary/10"
                  >
                    {isPolishing ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin text-primary" />
                        Rewriting...
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-3.5 text-primary" />
                        Make Constructive
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Textarea
                id="feedback-comments"
                placeholder="Write your thoughts about the discussion, clarity of guidance, and suggestions for future sessions..."
                rows={5}
                maxLength={DESCRIPTION_MAX_LENGTH}
                value={comments}
                onChange={(e) => {
                  setComments(e.target.value);
                  if (originalComments !== null) setOriginalComments(null);
                  if (commentError) setCommentError(null);
                }}
                disabled={isPolishing || isSubmitting}
                className={
                  commentError
                    ? "border-destructive focus-visible:ring-destructive/30"
                    : ""
                }
              />
              <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    charPct >= 95 ? "bg-amber-500" : "bg-primary/70"
                  }`}
                  style={{ width: `${charPct}%` }}
                />
              </div>
              {commentError && (
                <p className="text-xs font-medium text-destructive">
                  {commentError}
                </p>
              )}
            </div>
          </section>
        </CardContent>

        {/* Unified Card Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-border bg-card px-6 sm:px-8 py-4">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting || isPolishing}
            onClick={() => router.back()}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting || isPolishing}
            className="gap-2 min-w-[160px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Send className="size-4" />
                Submit Feedback
              </>
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
