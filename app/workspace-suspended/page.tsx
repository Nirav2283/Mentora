import React from "react";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { getSessionUser, isCollegeAccessBlocked } from "@/app/lib/auth";
import { Logout } from "@/app/actions/logout";
import { Button } from "@/app/components/ui/button";

export const dynamic = "force-dynamic";

export default async function WorkspaceSuspendedPage() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    redirect("/login");
  }

  if (
    sessionUser.Role === "SUPER_ADMIN" ||
    !isCollegeAccessBlocked(sessionUser.college)
  ) {
    if (sessionUser.Role === "ADMIN") redirect("/admin/dashboard");
    if (sessionUser.Role === "MENTOR") redirect("/mentor/dashboard");
    if (sessionUser.Role === "STUDENT") redirect("/student/dashboard");
    redirect("/super-admin/dashboard");
  }

  const statusLabel = "Unavailable";
  const heading = "Workspace temporarily unavailable";
  const description =
    "Access to your institution's mentoring portal is currently paused. Please contact your College Administrator for assistance.";

  const accentBarClass = "bg-primary";
  const dotClass = "bg-primary";
  const labelColorClass = "text-foreground";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background font-sans p-4 sm:p-6">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
        <div className={`h-1 w-full ${accentBarClass}`} />

        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
            <img
              src="/Mentora.png"
              alt="Mentora"
              className="h-7 w-auto object-contain"
            />
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${labelColorClass}`}
            >
              <span className={`size-2 rounded-full ${dotClass}`} />
              {statusLabel}
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {heading}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>

          <dl className="divide-y divide-border rounded-xl border border-border bg-background text-sm">
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-muted-foreground">Institution</dt>
              <dd className="text-right font-medium text-foreground">
                {sessionUser.college?.CollegeName || "Your institution"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-muted-foreground">Signed in as</dt>
              <dd className="truncate text-right font-medium text-foreground">
                {sessionUser.Email}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-muted-foreground">Role</dt>
              <dd className="text-right text-xs font-medium uppercase tracking-wide text-foreground">
                {sessionUser.Role}
              </dd>
            </div>
          </dl>

          <p className="text-xs text-muted-foreground">
            All mentoring records remain safe and will be available once your administrator restores access.
          </p>

          <form action={Logout} className="pt-1">
            <Button type="submit" className="w-full gap-2">
              <LogOut className="size-4" />
              Sign Out
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
