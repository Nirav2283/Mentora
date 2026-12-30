"use client";

import React, { useEffect, useRef, useState } from "react";

export function SidebarBrandLogo({
  collegeLogoUrl,
  collegeName,
  useCustomBranding,
}: {
  collegeLogoUrl?: string | null;
  collegeName?: string | null;
  useCustomBranding: boolean;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [ratio, setRatio] = useState<number | null>(null);

  const measure = (img: HTMLImageElement | null) => {
    if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      return;
    }
    setRatio(img.naturalWidth / img.naturalHeight);
  };

  useEffect(() => {
    measure(imgRef.current);
  }, [collegeLogoUrl]);

  if (!useCustomBranding || !collegeLogoUrl) {
    return (
      <div className="flex shrink-0 items-center px-2 py-1 min-h-[44px]">
        <img
          src="/Mentora.png"
          alt="Mentora"
          className="h-10 w-auto object-contain object-left"
        />
      </div>
    );
  }

  const isHorizontal = ratio !== null && ratio > 1.65;

  return (
    <div
      className={`flex w-full shrink-0 items-center px-2 py-1 min-h-[48px] ${
        isHorizontal ? "justify-start" : "justify-center"
      }`}
    >
      <img
        ref={imgRef}
        src={collegeLogoUrl}
        alt={collegeName || "College Logo"}
        onLoad={(e) => measure(e.currentTarget)}
        className={
          isHorizontal
            ? "max-h-12 max-w-full w-auto object-contain object-left"
            : "h-20 w-auto max-w-full object-contain object-center"
        }
      />
    </div>
  );
}
