"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_BYTES = 4 * 1024 * 1024;

interface CollegeLogoUploaderProps {
  /** Initial signed URL when already uploaded (used in Admin Settings). */
  initialLogoUrl?: string | null;
  /** If provided, uploads/deletes immediately via /api/college/logo. */
  immediate?: boolean;
  /** Called with the selected File (or null) when used in /register or /activate. */
  onPendingFileChange?: (file: File | null, previewUrl: string | null) => void;
  disabled?: boolean;
  label?: string;
}

export function CollegeLogoUploader({
  initialLogoUrl = null,
  immediate = false,
  onPendingFileChange,
  disabled = false,
  label = "College Logo (Horizontal or Square)",
}: CollegeLogoUploaderProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialLogoUrl);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPreviewUrl(initialLogoUrl);
  }, [initialLogoUrl]);

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      toast.error("Only PNG, JPG, and WebP logo images are supported.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Logo file size must not exceed 4 MB.");
      return;
    }

    if (!immediate) {
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return objectUrl;
      });
      onPendingFileChange?.(file, objectUrl);
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/college/logo", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to upload college logo.");
        return;
      }
      setPreviewUrl(data.logoUrl || null);
      toast.success("College logo updated across all portals.");
      router.refresh();
    } catch {
      toast.error("Network error while uploading logo.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!immediate) {
      setPreviewUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return null;
      });
      onPendingFileChange?.(null, null);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/college/logo", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to remove logo.");
        return;
      }
      setPreviewUrl(null);
      toast.success("College logo removed. Mentora logo restored.");
      router.refresh();
    } catch {
      toast.error("Network error while removing logo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4 min-w-0">
          {previewUrl ? (
            <div className="flex h-14 max-w-[220px] min-w-[120px] items-center justify-center rounded-lg border border-border bg-card px-3 py-2">
              <img
                src={previewUrl}
                alt="College Logo Preview"
                className="max-h-10 max-w-full w-auto object-contain object-center"
              />
            </div>
          ) : (
            <div className="flex h-14 w-28 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
              <ImagePlus className="size-5" />
            </div>
          )}

          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-foreground">{label}</p>
            <p className="text-xs text-muted-foreground">
              PNG, JPG, or WebP up to 4 MB. Horizontal wordmarks &amp; square crests both work cleanly.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleSelectFile}
            disabled={disabled || busy}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}
            className="gap-1.5"
          >
            {busy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Upload className="size-3.5" />
            )}
            {previewUrl ? "Change Logo" : "Upload Logo"}
          </Button>
          {previewUrl && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled || busy}
              onClick={handleRemove}
              className="size-8 text-muted-foreground hover:text-destructive"
              title="Remove logo"
              aria-label="Remove college logo"
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
