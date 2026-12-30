"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Info,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { Badge } from "@/app/components/ui/badge";
import { ThemedSelect } from "@/app/components/ui/themed-select";
import { CollegeLogoUploader } from "@/app/components/CollegeLogoUploader";
import {
  getIncludedFeatureLabels,
  type PlanSnapshotData,
} from "@/app/lib/billingSchema";
import type { StateOption, UniversityTypeOption } from "@/app/lib/collegeLookups";

interface ActivationPayload {
  isExistingCollege?: boolean;
  invite: {
    recipientEmail: string;
    expiresAt: string;
  };
  order: {
    orderSid: string;
    invoiceNumber: string;
    buyerName: string;
    buyerInstitution: string;
    buyerPhone: string;
    address: string;
    collegeCode: string;
    amountInr: number;
    termStartsAt: string | null;
    termEndsAt: string | null;
    appliedAt?: string | null;
    planSnapshot: PlanSnapshotData;
  };
}

type WizardStep = 1 | 2 | 3;

const STEPS: Array<{ num: WizardStep; title: string; subtitle: string }> = [
  { num: 1, title: "Your institution", subtitle: "Details & campus address" },
  { num: 2, title: "Administrator", subtitle: "Your primary contact" },
  { num: 3, title: "Review & activate", subtitle: "Check everything together" },
];

function RequiredStar() {
  return (
    <span className="ml-0.5 font-semibold text-red-600" aria-hidden="true">
      *
    </span>
  );
}

function suggestCode(name: string) {
  const words = name
    .replace(/[^A-Za-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "COLL";
  if (words.length === 1) return words[0].slice(0, 6).toUpperCase();
  return words
    .map((w) => w.slice(0, 2))
    .join("")
    .toUpperCase()
    .slice(0, 8);
}

function splitName(full: string): {
  firstName: string;
  middleName: string;
  lastName: string;
} {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", middleName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], middleName: "", lastName: "" };
  if (parts.length === 2) {
    return { firstName: parts[0], middleName: "", lastName: parts[1] };
  }
  return {
    firstName: parts[0],
    middleName: parts.slice(1, -1).join(" "),
    lastName: parts[parts.length - 1],
  };
}

function digits10(raw: string): string {
  const d = raw.replace(/\D/g, "");
  return d.length > 10 ? d.slice(-10) : d;
}

export function ActivateClient({
  universityTypes,
  states,
}: {
  universityTypes: UniversityTypeOption[];
  states: StateOption[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<ActivationPayload | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [step, setStep] = useState<WizardStep>(1);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingLogoPreview, setPendingLogoPreview] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [college, setCollege] = useState({
    collegeName: "",
    shortName: "",
    collegeCode: "",
    institutionType: "",
    universityTypeId: undefined as number | undefined,
    website: "",
    officialEmail: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "Gujarat",
    stateId: states.find((s) => s.name.toLowerCase() === "gujarat")?.id ?? undefined,
    pinCode: "",
    country: "India",
  });

  const [admin, setAdmin] = useState({
    firstName: "",
    middleName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  useEffect(() => {
    if (!token) {
      setError("Activation token is missing from the link.");
      setLoading(false);
      return;
    }

    (async () => {
      try {
        const res = await fetch(`/api/activate?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Invalid or expired activation link.");
          return;
        }
        setPayload(data);
        const snap = (data.order.planSnapshot || {}) as Partial<PlanSnapshotData>;
        const phone10 = digits10(data.order.buyerPhone || "");
        const nameParts = splitName(data.order.buyerName || "");

        setCollege({
          collegeName: data.order.buyerInstitution || "",
          shortName: "",
          collegeCode:
            data.order.collegeCode ||
            suggestCode(data.order.buyerInstitution || ""),
          institutionType: "",
          universityTypeId: undefined,
          website: "",
          officialEmail: data.invite.recipientEmail || "",
          phone: phone10,
          addressLine1: snap.billingAddress || data.order.address || "",
          addressLine2: "",
          city: "",
          state: snap.billingState || "Gujarat",
          stateId:
            states.find(
              (s) =>
                s.name.toLowerCase() ===
                (snap.billingState || "Gujarat").toLowerCase()
            )?.id ?? undefined,
          pinCode: (snap.billingPinCode || "").replace(/\D/g, "").slice(0, 6),
          country: "India",
        });

        setAdmin({
          firstName: nameParts.firstName,
          middleName: nameParts.middleName,
          lastName: nameParts.lastName,
          email: data.invite.recipientEmail || "",
          phone: phone10,
          password: "",
          confirmPassword: "",
        });
      } catch {
        setError("Could not verify activation link. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const selectedTypeMeta = useMemo(
    () =>
      universityTypes.find((t) => t.name === college.institutionType) || null,
    [universityTypes, college.institutionType]
  );

  const fullAdminName = [admin.firstName, admin.middleName, admin.lastName]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

  const validateStep1 = (): boolean => {
    setFormError("");
    const errs: Record<string, string> = {};

    if (!college.collegeName.trim() || college.collegeName.trim().length < 3) {
      errs.collegeName = "Institution name must be at least 3 characters";
    }
    if (!/^[A-Za-z0-9_-]{2,30}$/.test(college.collegeCode.trim())) {
      errs.collegeCode =
        "Code must be 2–30 characters (letters, numbers, - or _)";
    }
    if (!college.institutionType.trim()) {
      errs.institutionType = "Please select an institution type";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(college.officialEmail.trim())) {
      errs.officialEmail = "Enter a valid official college email";
    }
    if (!/^\d{10}$/.test(college.phone.replace(/\D/g, ""))) {
      errs.phone = "Enter a valid 10-digit phone number";
    }
    if (
      college.website.trim() &&
      !/^https?:\/\/.+/i.test(college.website.trim()) &&
      !/^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(college.website.trim())
    ) {
      errs.website = "Enter a valid website URL";
    }
    if (!college.addressLine1.trim() || college.addressLine1.trim().length < 3) {
      errs.addressLine1 = "Address line 1 is required";
    }
    if (!college.city.trim() || college.city.trim().length < 2) {
      errs.city = "City is required";
    }
    if (!college.state.trim()) {
      errs.state = "Please select a state";
    }
    if (!/^\d{6}$/.test(college.pinCode.trim())) {
      errs.pinCode = "Enter a valid 6-digit PIN code";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError("Please fix the highlighted fields before continuing.");
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const validateStep2 = (): boolean => {
    setFormError("");
    const errs: Record<string, string> = {};

    if (!admin.firstName.trim() || admin.firstName.trim().length < 2) {
      errs.firstName = "First name is required";
    }
    if (!admin.lastName.trim() || admin.lastName.trim().length < 2) {
      errs.lastName = "Last name is required";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email.trim())) {
      errs.adminEmail = "Enter a valid administrator email";
    }
    if (!/^\d{10}$/.test(admin.phone.replace(/\D/g, ""))) {
      errs.adminPhone = "Enter a valid 10-digit mobile number";
    }
    if (admin.password.length < 8) {
      errs.password = "Password must be at least 8 characters";
    }
    if (admin.password !== admin.confirmPassword) {
      errs.confirmPassword = "Passwords do not match";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError("Please fix the highlighted administrator details.");
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const goToStep = (target: WizardStep) => {
    if (target === step) return;
    if (target < step) {
      setFormError("");
      setStep(target);
      return;
    }
    if (step === 1 && !validateStep1()) return;
    if (target === 3 && !validateStep2()) return;
    setStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleActivateNewCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          collegeName: college.collegeName.trim(),
          shortName: college.shortName.trim() || null,
          collegeCode: college.collegeCode.trim().toUpperCase(),
          institutionType: college.institutionType.trim() || null,
          universityTypeId: college.universityTypeId ?? null,
          website: college.website.trim() || null,
          officialEmail: college.officialEmail.trim(),
          phone: college.phone.replace(/\D/g, ""),
          addressLine1: college.addressLine1.trim(),
          addressLine2: college.addressLine2.trim() || null,
          city: college.city.trim(),
          state: college.state.trim(),
          stateId: college.stateId ?? null,
          pinCode: college.pinCode.trim(),
          country: college.country.trim() || "India",
          adminName: fullAdminName,
          adminEmail: admin.email.trim(),
          adminPhone: admin.phone.replace(/\D/g, ""),
          password: admin.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not complete activation");
        toast.error(data.error || "Could not complete activation");
        return;
      }
      if (pendingLogoFile && payload?.order.planSnapshot?.mentoraFeatures?.featCustomBranding) {
        const logoData = new FormData();
        logoData.append("file", pendingLogoFile);
        await fetch("/api/college/logo", {
          method: "POST",
          body: logoData,
        }).catch(() => null);
      }
      toast.success("Welcome to Mentora! Your college account is now active.");
      router.push(data.redirectTo || "/admin/dashboard");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
          Verifying your activation link...
        </div>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Card className="max-w-md w-full rounded-2xl">
          <CardContent className="p-6 text-center space-y-4">
            <AlertCircle className="mx-auto size-10 text-destructive" />
            <h1 className="text-lg font-bold">Activation Link Unavailable</h1>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Link href="/login">
              <Button variant="outline" className="w-full">
                Go to Sign In
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const snap = payload.order.planSnapshot;
  const featureGroups = getIncludedFeatureLabels(snap);
  const included = [...featureGroups.mentora, ...featureGroups.ai].filter(
    (f) => f.included
  );

  // Reusable Plan Card (used in both Existing & New College views)
  const planCard = (
    <Card className="overflow-hidden rounded-2xl border-border bg-card shadow-sm">
      <div className="border-b border-border bg-primary/5 px-5 py-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
          <Sparkles className="size-3.5 text-primary" />
          Selected Plan
        </div>
        <Badge variant="success" className="text-[10px]">
          Verified
        </Badge>
      </div>
      <CardContent className="space-y-4 p-5 text-sm">
        <div>
          <h3 className="text-lg font-extrabold text-foreground">
            {snap.planName} Plan
          </h3>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-black text-foreground">
              ₹{payload.order.amountInr.toLocaleString("en-IN")}
            </span>
            <span className="text-xs text-muted-foreground">
              / {snap.billingCycle === "Yearly" ? "year" : "month"}
            </span>
          </div>
          <p className="mt-1 text-[11px] font-mono text-muted-foreground">
            Invoice: {payload.order.invoiceNumber}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-3 text-xs">
          <div>
            <p className="text-muted-foreground">Institutes</p>
            <p className="font-bold text-foreground">
              {snap.limits.maxInstitutes === -1 ? "Unlimited" : snap.limits.maxInstitutes}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Departments</p>
            <p className="font-bold text-foreground">
              {snap.limits.maxDepartments === -1 ? "Unlimited" : snap.limits.maxDepartments}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Students</p>
            <p className="font-bold text-foreground">
              {snap.limits.maxStudents === -1 ? "Unlimited" : snap.limits.maxStudents}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Mentors</p>
            <p className="font-bold text-foreground">
              {snap.limits.maxMentors === -1 ? "Unlimited" : snap.limits.maxMentors}
            </p>
          </div>
        </div>

        <div className="border-t border-border pt-3 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Included Modules ({included.length})
          </div>
          <div className="space-y-1.5">
            {included.map((f) => (
              <div key={f.key} className="flex items-center gap-2 text-xs">
                <Check className="size-3.5 text-emerald-600 shrink-0" />
                <span>{f.label}</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  // EXISTING COLLEGE: Confirm reactivation / plan change (no re-onboarding!)
  if (payload.isExistingCollege) {
    return (
      <div className="min-h-screen bg-background text-foreground font-sans flex flex-col">
        <header className="sticky top-0 z-40 w-full border-b border-border bg-card/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-8">
            <Link href="/">
              <img src="/Mentora.png" alt="Mentora" className="h-9 w-auto object-contain" />
            </Link>
            <Badge variant="success" className="gap-1.5 px-3 py-1">
              <ShieldCheck className="size-3.5" />
              Payment Verified · {payload.order.invoiceNumber}
            </Badge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[310px_1fr]">
            <aside>{planCard}</aside>
            <Card className="h-fit rounded-2xl">
              <CardHeader className="border-b pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <ShieldCheck className="size-5 text-emerald-600" />
                  Confirm Plan Activation for {payload.order.buyerInstitution}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Your existing college workspace, admin account, mentors, and student records will stay untouched.
                </p>
              </CardHeader>
              <CardContent className="p-6 space-y-5">
                <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">College</span>
                    <span className="font-semibold">{payload.order.buyerInstitution}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">New Plan</span>
                    <span className="font-semibold">
                      {snap.planName} ({snap.billingCycle})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Invoice</span>
                    <span className="font-mono font-semibold">{payload.order.invoiceNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Admin Login Email</span>
                    <span className="font-medium">{payload.invite.recipientEmail}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        const res = await fetch("/api/activate", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ token }),
                        });
                        const data = await res.json();
                        if (!res.ok) {
                          toast.error(data.error || "Could not activate plan");
                          return;
                        }
                        toast.success(
                          "Plan activated on your existing workspace! Sign in with your existing admin account."
                        );
                        router.push(data.redirectTo || "/login");
                      } catch {
                        toast.error("Network error. Please try again.");
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="flex-1 h-11 font-semibold"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="mr-2 size-4 animate-spin" />
                        Activating Plan...
                      </>
                    ) : (
                      "Activate Plan & Go to Sign In"
                    )}
                  </Button>
                  <Link href="/login">
                    <Button type="button" variant="outline" className="h-11 w-full sm:w-auto">
                      Sign In Directly
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  // NEW COLLEGE: 3-Step Onboarding Wizard matching /register
  return (
    <div className="min-h-screen bg-background text-foreground font-sans flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-8">
          <Link href="/" className="flex items-center">
            <img src="/Mentora.png" alt="Mentora" className="h-9 w-auto object-contain" />
          </Link>
          <Badge variant="success" className="gap-1.5 px-3 py-1">
            <ShieldCheck className="size-3.5" />
            Payment Verified · {payload.order.invoiceNumber}
          </Badge>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[290px_1fr] lg:gap-12">
          {/* Left Sidebar: Stepper + Selected Plan Card */}
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
                Paid onboarding
              </p>
              <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-foreground">
                Your institution&apos;s next chapter.
              </h2>
            </div>

            <ol className="space-y-4 pt-1">
              {STEPS.map((s) => {
                const isDone = step > s.num;
                const isCurrent = step === s.num;
                return (
                  <li key={s.num}>
                    <button
                      type="button"
                      onClick={() => goToStep(s.num)}
                      className="group flex w-full items-start gap-3.5 text-left cursor-pointer"
                    >
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-all ${
                          isDone
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : isCurrent
                              ? "border-primary bg-primary text-primary-foreground shadow-sm"
                              : "border-border bg-card text-muted-foreground group-hover:border-foreground/30"
                        }`}
                      >
                        {isDone ? <Check className="size-4" /> : s.num}
                      </span>
                      <span className="pt-0.5">
                        <span
                          className={`block text-sm font-bold leading-snug ${
                            isCurrent || isDone
                              ? "text-foreground"
                              : "text-muted-foreground"
                          }`}
                        >
                          {s.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {s.subtitle}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {planCard}
          </aside>

          {/* Right Form Content */}
          <section className="min-w-0">
            <form onSubmit={handleActivateNewCollege} noValidate className="space-y-6">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Step {step} of 3
                </p>
                <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
                  {step === 1 && "Let's meet your institution."}
                  {step === 2 && "A person to bring it all together."}
                  {step === 3 && "One final look. Then you're ready."}
                </h1>
                <p className="text-sm text-muted-foreground sm:text-base">
                  {step === 1 &&
                    "Confirm your institution details and campus address to complete onboarding."}
                  {step === 2 &&
                    "Set up the primary administrator account and password for your Mentora workspace."}
                  {step === 3 &&
                    "Review everything below before launching your activated workspace."}
                </p>
              </div>

              {formError && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                  {formError}
                </div>
              )}

              {/* STEP 1: INSTITUTION & ADDRESS */}
              {step === 1 && (
                <div className="space-y-6">
                  <Card className="rounded-2xl">
                    <CardContent className="p-6 space-y-5">
                      <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                        <Building2 className="size-4 text-primary" />
                        Institution Information
                      </h2>

                      <div className="space-y-1.5">
                        <Label htmlFor="act-college-name">
                          Institution Name <RequiredStar />
                        </Label>
                        <Input
                          id="act-college-name"
                          maxLength={180}
                          className={`h-11 ${fieldErrors.collegeName ? "border-destructive" : ""}`}
                          value={college.collegeName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCollege((p) => ({
                              ...p,
                              collegeName: val,
                              collegeCode: codeManuallyEdited
                                ? p.collegeCode
                                : suggestCode(val),
                            }));
                          }}
                        />
                        {fieldErrors.collegeName && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.collegeName}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="act-short-name">Short Display Name</Label>
                          <Input
                            id="act-short-name"
                            maxLength={60}
                            placeholder="e.g. CVM"
                            className="h-11"
                            value={college.shortName}
                            onChange={(e) =>
                              setCollege((p) => ({ ...p, shortName: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="act-college-code">
                            Institution Code <RequiredStar />
                          </Label>
                          <Input
                            id="act-college-code"
                            maxLength={30}
                            placeholder="e.g. CVMU"
                            className={`h-11 uppercase ${fieldErrors.collegeCode ? "border-destructive" : ""}`}
                            value={college.collegeCode}
                            onChange={(e) => {
                              setCodeManuallyEdited(true);
                              setCollege((p) => ({
                                ...p,
                                collegeCode: e.target.value.toUpperCase(),
                              }));
                            }}
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Auto-generated from name. You can edit it.
                          </p>
                          {fieldErrors.collegeCode && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.collegeCode}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label>
                          Institution Type <RequiredStar />
                        </Label>
                        <ThemedSelect
                          searchable
                          searchPlaceholder="Search university / college type..."
                          emptyText="No matching institution type"
                          value={college.institutionType}
                          onChange={(val) => {
                            const matched = universityTypes.find((t) => t.name === val);
                            setCollege((p) => ({
                              ...p,
                              institutionType: val,
                              universityTypeId: matched?.id ?? undefined,
                            }));
                          }}
                          placeholder="Select institution type..."
                          options={universityTypes.map((t) => ({
                            value: t.name,
                            label: t.name,
                            keywords: t.description || t.code,
                          }))}
                        />
                        {selectedTypeMeta && (
                          <p className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-muted-foreground">
                            <span>Selected Type:</span>
                            <Badge variant="secondary" className="font-semibold">
                              {selectedTypeMeta.name}
                            </Badge>
                            {selectedTypeMeta.description && (
                              <span>— {selectedTypeMeta.description}</span>
                            )}
                          </p>
                        )}
                        {fieldErrors.institutionType && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.institutionType}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="act-email">
                            Official College Email <RequiredStar />
                          </Label>
                          <Input
                            id="act-email"
                            type="email"
                            className={`h-11 ${fieldErrors.officialEmail ? "border-destructive" : ""}`}
                            value={college.officialEmail}
                            onChange={(e) =>
                              setCollege((p) => ({ ...p, officialEmail: e.target.value }))
                            }
                          />
                          {fieldErrors.officialEmail && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.officialEmail}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="act-phone">
                            College Phone Number <RequiredStar />
                          </Label>
                          <div className="flex">
                            <span className="inline-flex h-11 items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm font-semibold text-muted-foreground">
                              +91
                            </span>
                            <Input
                              id="act-phone"
                              type="tel"
                              inputMode="numeric"
                              maxLength={10}
                              className={`h-11 rounded-l-none ${fieldErrors.phone ? "border-destructive" : ""}`}
                              value={college.phone}
                              onChange={(e) =>
                                setCollege((p) => ({
                                  ...p,
                                  phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                                }))
                              }
                            />
                          </div>
                          {fieldErrors.phone && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.phone}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="act-website">Website (optional)</Label>
                        <Input
                          id="act-website"
                          type="url"
                          placeholder="e.g. https://www.college.edu.in"
                          className={`h-11 ${fieldErrors.website ? "border-destructive" : ""}`}
                          value={college.website}
                          onChange={(e) =>
                            setCollege((p) => ({ ...p, website: e.target.value }))
                          }
                        />
                        {fieldErrors.website && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.website}
                          </p>
                        )}
                      </div>

                      {Boolean(snap.mentoraFeatures?.featCustomBranding) && (
                        <div className="space-y-1.5 pt-1">
                          <Label>Institution Logo (Optional — Custom Branding)</Label>
                          <CollegeLogoUploader
                            initialLogoUrl={pendingLogoPreview}
                            onPendingFileChange={(file, preview) => {
                              setPendingLogoFile(file);
                              setPendingLogoPreview(preview);
                            }}
                          />
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="rounded-2xl">
                    <CardContent className="p-6 space-y-5">
                      <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                        <MapPin className="size-4 text-primary" />
                        Institution Address
                      </h2>

                      <div className="space-y-1.5">
                        <Label htmlFor="act-addr1">
                          Address Line 1 <RequiredStar />
                        </Label>
                        <Input
                          id="act-addr1"
                          placeholder="Campus street address, landmark"
                          className={`h-11 ${fieldErrors.addressLine1 ? "border-destructive" : ""}`}
                          value={college.addressLine1}
                          onChange={(e) =>
                            setCollege((p) => ({ ...p, addressLine1: e.target.value }))
                          }
                        />
                        {fieldErrors.addressLine1 && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.addressLine1}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="act-addr2">Address Line 2 (optional)</Label>
                        <Input
                          id="act-addr2"
                          placeholder="Area, building, or post office"
                          className="h-11"
                          value={college.addressLine2}
                          onChange={(e) =>
                            setCollege((p) => ({ ...p, addressLine2: e.target.value }))
                          }
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="act-city">
                            City <RequiredStar />
                          </Label>
                          <Input
                            id="act-city"
                            placeholder="e.g. Anand"
                            className={`h-11 ${fieldErrors.city ? "border-destructive" : ""}`}
                            value={college.city}
                            onChange={(e) =>
                              setCollege((p) => ({ ...p, city: e.target.value }))
                            }
                          />
                          {fieldErrors.city && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.city}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label>
                            State <RequiredStar />
                          </Label>
                          <ThemedSelect
                            searchable
                            searchPlaceholder="Search state or union territory..."
                            emptyText="No matching state"
                            value={college.state}
                            onChange={(val) => {
                              const matched = states.find((s) => s.name === val);
                              setCollege((p) => ({
                                ...p,
                                state: val,
                                stateId: matched?.id ?? undefined,
                              }));
                            }}
                            placeholder="Select state..."
                            options={states.map((st) => ({
                              value: st.name,
                              label: st.name,
                              keywords: st.code,
                            }))}
                          />
                          {fieldErrors.state && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.state}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="act-pin">
                            PIN Code <RequiredStar />
                          </Label>
                          <Input
                            id="act-pin"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="e.g. 388120"
                            className={`h-11 ${fieldErrors.pinCode ? "border-destructive" : ""}`}
                            value={college.pinCode}
                            onChange={(e) =>
                              setCollege((p) => ({
                                ...p,
                                pinCode: e.target.value.replace(/\D/g, "").slice(0, 6),
                              }))
                            }
                          />
                          {fieldErrors.pinCode && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.pinCode}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="act-country">
                            Country <RequiredStar />
                          </Label>
                          <Input
                            id="act-country"
                            className="h-11 bg-muted/40"
                            value={college.country}
                            onChange={(e) =>
                              setCollege((p) => ({ ...p, country: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => goToStep(2)}
                      className="gap-2"
                    >
                      Next: Admin Account
                      <ArrowRight className="size-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 2: ADMINISTRATOR */}
              {step === 2 && (
                <div className="space-y-6">
                  <Card className="rounded-2xl">
                    <CardContent className="p-6 space-y-5">
                      <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4 text-xs text-foreground">
                        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
                        <p className="leading-relaxed">
                          This email is pre-verified from your paid order. You&apos;ll be signed
                          in immediately as the primary administrator once you activate.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="act-first">
                            First Name <RequiredStar />
                          </Label>
                          <Input
                            id="act-first"
                            className={`h-11 ${fieldErrors.firstName ? "border-destructive" : ""}`}
                            value={admin.firstName}
                            onChange={(e) =>
                              setAdmin((p) => ({ ...p, firstName: e.target.value }))
                            }
                          />
                          {fieldErrors.firstName && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.firstName}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="act-middle">Middle Name</Label>
                          <Input
                            id="act-middle"
                            className="h-11"
                            value={admin.middleName}
                            onChange={(e) =>
                              setAdmin((p) => ({ ...p, middleName: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="act-last">
                            Last Name <RequiredStar />
                          </Label>
                          <Input
                            id="act-last"
                            className={`h-11 ${fieldErrors.lastName ? "border-destructive" : ""}`}
                            value={admin.lastName}
                            onChange={(e) =>
                              setAdmin((p) => ({ ...p, lastName: e.target.value }))
                            }
                          />
                          {fieldErrors.lastName && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.lastName}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="act-admin-email">
                            Admin Email Address <RequiredStar />
                          </Label>
                          <Input
                            id="act-admin-email"
                            type="email"
                            className={`h-11 ${fieldErrors.adminEmail ? "border-destructive" : ""}`}
                            value={admin.email}
                            onChange={(e) =>
                              setAdmin((p) => ({ ...p, email: e.target.value }))
                            }
                          />
                          {fieldErrors.adminEmail && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.adminEmail}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="act-admin-phone">
                            Phone Number <RequiredStar />
                          </Label>
                          <div className="flex">
                            <span className="inline-flex h-11 items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm font-semibold text-muted-foreground">
                              +91
                            </span>
                            <Input
                              id="act-admin-phone"
                              type="tel"
                              inputMode="numeric"
                              maxLength={10}
                              className={`h-11 rounded-l-none ${fieldErrors.adminPhone ? "border-destructive" : ""}`}
                              value={admin.phone}
                              onChange={(e) =>
                                setAdmin((p) => ({
                                  ...p,
                                  phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                                }))
                              }
                            />
                          </div>
                          {fieldErrors.adminPhone && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.adminPhone}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="act-password">
                            Create Password <RequiredStar />
                          </Label>
                          <div className="relative">
                            <Input
                              id="act-password"
                              type={showPassword ? "text" : "password"}
                              placeholder="Minimum 8 characters"
                              className={`h-11 pr-10 ${fieldErrors.password ? "border-destructive" : ""}`}
                              value={admin.password}
                              onChange={(e) =>
                                setAdmin((p) => ({ ...p, password: e.target.value }))
                              }
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            >
                              {showPassword ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </button>
                          </div>
                          {fieldErrors.password && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.password}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="act-confirm">
                            Confirm Password <RequiredStar />
                          </Label>
                          <div className="relative">
                            <Input
                              id="act-confirm"
                              type={showConfirmPassword ? "text" : "password"}
                              placeholder="Re-enter password"
                              className={`h-11 pr-10 ${fieldErrors.confirmPassword ? "border-destructive" : ""}`}
                              value={admin.confirmPassword}
                              onChange={(e) =>
                                setAdmin((p) => ({
                                  ...p,
                                  confirmPassword: e.target.value,
                                }))
                              }
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            >
                              {showConfirmPassword ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </button>
                          </div>
                          {fieldErrors.confirmPassword && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.confirmPassword}
                            </p>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <div className="flex items-center justify-between gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => goToStep(1)}
                      className="gap-2"
                    >
                      <ArrowLeft className="size-4" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => goToStep(3)}
                      className="gap-2"
                    >
                      Review your details
                      <ArrowRight className="size-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 3: REVIEW & ACTIVATE */}
              {step === 3 && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3 rounded-xl border border-emerald-600/30 bg-emerald-500/5 p-4 text-xs text-foreground">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    <p className="leading-relaxed">
                      Your payment for <strong>{payload.order.invoiceNumber}</strong> is verified.
                      Review your details below and click <strong>Activate Mentora Account</strong>{" "}
                      to launch your {snap.planName} workspace immediately.
                    </p>
                  </div>

                  <Card className="rounded-2xl">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                          <Building2 className="size-4 text-primary" />
                          Institution details
                        </h3>
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                      <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-muted-foreground">Name</dt>
                          <dd className="font-semibold text-foreground">{college.collegeName}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Short Display Name</dt>
                          <dd className="font-semibold text-foreground">{college.shortName || "—"}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Institution Code</dt>
                          <dd className="font-semibold font-mono text-foreground">{college.collegeCode}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Institution Type</dt>
                          <dd className="font-semibold text-foreground">{college.institutionType}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Official Email</dt>
                          <dd className="font-semibold text-foreground">{college.officialEmail}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Phone</dt>
                          <dd className="font-semibold text-foreground">+91 {college.phone}</dd>
                        </div>
                        {college.website && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted-foreground">Website</dt>
                            <dd className="font-semibold text-foreground">{college.website}</dd>
                          </div>
                        )}
                        {pendingLogoPreview && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted-foreground mb-1">Institution Logo</dt>
                            <dd>
                              <img
                                src={pendingLogoPreview}
                                alt="Selected Logo"
                                className="max-h-10 w-auto object-contain rounded border border-border bg-background p-1"
                              />
                            </dd>
                          </div>
                        )}
                      </dl>
                    </CardContent>
                  </Card>

                  <Card className="rounded-2xl">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                          <MapPin className="size-4 text-primary" />
                          Address
                        </h3>
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                      <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-muted-foreground">Address Line 1</dt>
                          <dd className="font-semibold text-foreground">{college.addressLine1}</dd>
                        </div>
                        {college.addressLine2 && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted-foreground">Address Line 2</dt>
                            <dd className="font-semibold text-foreground">{college.addressLine2}</dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-xs text-muted-foreground">City</dt>
                          <dd className="font-semibold text-foreground">{college.city}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">State</dt>
                          <dd className="font-semibold text-foreground">{college.state}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">PIN Code</dt>
                          <dd className="font-semibold text-foreground">{college.pinCode}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Country</dt>
                          <dd className="font-semibold text-foreground">{college.country}</dd>
                        </div>
                      </dl>
                    </CardContent>
                  </Card>

                  <Card className="rounded-2xl">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                          <User className="size-4 text-primary" />
                          Admin Account
                        </h3>
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                      <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-muted-foreground">Name</dt>
                          <dd className="font-semibold text-foreground">{fullAdminName}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Email</dt>
                          <dd className="font-semibold text-foreground">{admin.email}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Phone</dt>
                          <dd className="font-semibold text-foreground">+91 {admin.phone}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Active Plan</dt>
                          <dd className="font-semibold text-foreground">
                            {snap.planName} ({snap.billingCycle})
                          </dd>
                        </div>
                      </dl>
                    </CardContent>
                  </Card>

                  <div className="flex items-center justify-between gap-4 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => goToStep(2)}
                      disabled={submitting}
                      className="gap-2"
                    >
                      <ArrowLeft className="size-4" />
                      Back
                    </Button>
                    <Button
                      type="submit"
                      size="lg"
                      disabled={submitting}
                      className="gap-2"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          Activating Workspace...
                        </>
                      ) : (
                        <>
                          Activate Mentora Account
                          <ArrowRight className="size-4" />
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
