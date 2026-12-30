"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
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
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { Badge } from "@/app/components/ui/badge";
import { Card, CardContent } from "@/app/components/ui/card";
import { ThemedSelect } from "@/app/components/ui/themed-select";
import { CollegeLogoUploader } from "@/app/components/CollegeLogoUploader";
import { trackedFetch } from "@/app/lib/trackedFetch";
import { useNavProgress } from "@/app/components/NavigationProgress";
import {
  AI_FEATURE_OPTIONS,
  MENTORA_FEATURE_OPTIONS,
  formatNumericRupee,
  formatPlanLimit,
  getBillingDurationDays,
  getBillingSuffix,
  type SubscriptionPlanDTO,
} from "@/app/lib/planSchema";
import {
  CollegeRegisterSchema,
  SetupAdminSchema,
  getZodFieldErrors,
} from "@/app/lib/validation";
import type { StateOption, UniversityTypeOption } from "@/app/lib/collegeLookups";

type WizardStep = 1 | 2 | 3;

const STEPS: Array<{ num: WizardStep; title: string; subtitle: string }> = [
  { num: 1, title: "Your institution", subtitle: "Details & campus address" },
  { num: 2, title: "Administrator", subtitle: "Your primary contact" },
  { num: 3, title: "Review & submit", subtitle: "Check everything together" },
];

function RequiredStar() {
  return (
    <span className="ml-0.5 font-semibold text-red-600" aria-hidden="true">
      *
    </span>
  );
}

function suggestCode(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 6).toUpperCase();
  return words
    .map((w) => w.slice(0, 2))
    .join("")
    .toUpperCase()
    .slice(0, 8);
}

export function CollegeRegisterWizard({
  selectedPlan,
  explicitSelection,
  universityTypes,
  states,
}: {
  selectedPlan: SubscriptionPlanDTO | null;
  explicitSelection: boolean;
  universityTypes: UniversityTypeOption[];
  states: StateOption[];
}) {
  const { navigate } = useNavProgress();
  const [step, setStep] = useState<WizardStep>(1);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdCollegeSid, setCreatedCollegeSid] = useState<string | null>(null);
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingLogoPreview, setPendingLogoPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [college, setCollege] = useState({
    CollegeName: "",
    ShortName: "",
    CollegeCode: "",
    InstitutionType: "",
    UniversityTypeID: undefined as number | undefined,
    Website: "",
    Email: "",
    Phone: "",
    AddressLine1: "",
    AddressLine2: "",
    City: "",
    State: "Gujarat",
    StateID: states.find((s) => s.name.toLowerCase() === "gujarat")?.id ?? undefined,
    PinCode: "",
    Country: "India",
  });

  const [admin, setAdmin] = useState({
    FirstName: "",
    MiddleName: "",
    LastName: "",
    Email: "",
    Phone: "",
    Password: "",
    ConfirmPassword: "",
  });

  const selectedTypeMeta = useMemo(
    () =>
      universityTypes.find((t) => t.name === college.InstitutionType) || null,
    [universityTypes, college.InstitutionType]
  );

  const includedFeatures = useMemo(() => {
    if (!selectedPlan) return [];
    const list: string[] = [];
    for (const opt of MENTORA_FEATURE_OPTIONS) {
      if (selectedPlan[opt.dbKey as keyof SubscriptionPlanDTO]) {
        list.push(opt.label);
      }
    }
    for (const opt of AI_FEATURE_OPTIONS) {
      if (selectedPlan[opt.dbKey as keyof SubscriptionPlanDTO]) {
        list.push(opt.label);
      }
    }
    return list;
  }, [selectedPlan]);

  const adminFullName = [admin.FirstName, admin.MiddleName, admin.LastName]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

  const updateCollegeName = (val: string) => {
    setCollege((prev) => ({
      ...prev,
      CollegeName: val,
      CollegeCode: codeManuallyEdited ? prev.CollegeCode : suggestCode(val),
    }));
  };

  const validateStep1 = (): boolean => {
    setError("");
    const errs: Record<string, string> = {};

    const parsed = CollegeRegisterSchema.safeParse({
      ...college,
      PlanSID: selectedPlan?.PlanSID,
    });
    if (!parsed.success) {
      Object.assign(errs, getZodFieldErrors(parsed.error));
    }

    if (!college.InstitutionType.trim()) {
      errs.InstitutionType = "Please select an institution type";
    }
    if (!college.AddressLine1.trim() || college.AddressLine1.trim().length < 3) {
      errs.AddressLine1 = "Address line 1 is required";
    }
    if (!college.City.trim() || college.City.trim().length < 2) {
      errs.City = "City is required";
    }
    if (!college.State.trim()) {
      errs.State = "Please select a state";
    }
    if (!/^\d{6}$/.test(college.PinCode.trim())) {
      errs.PinCode = "Enter a valid 6-digit PIN code";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setError("Please fix the highlighted fields before continuing.");
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const validateStep2 = (): boolean => {
    setError("");
    const errs: Record<string, string> = {};

    if (!admin.FirstName.trim() || admin.FirstName.trim().length < 2) {
      errs.FirstName = "First name is required";
    }
    if (!admin.LastName.trim() || admin.LastName.trim().length < 2) {
      errs.LastName = "Last name is required";
    }
    if (!/^\d{10}$/.test(admin.Phone.replace(/\D/g, ""))) {
      errs.AdminPhone = "Enter a valid 10-digit mobile number";
    }

    const parsed = SetupAdminSchema.safeParse({
      Name: adminFullName || "A",
      Email: admin.Email,
      MobileNo: admin.Phone.replace(/\D/g, ""),
      Password: admin.Password,
      CollegeSID: "COL0000000000000000",
    });

    if (!parsed.success) {
      const zodErrs = getZodFieldErrors(parsed.error);
      if (zodErrs.Email) errs.AdminEmail = zodErrs.Email;
      if (zodErrs.Password) errs.Password = zodErrs.Password;
      if (zodErrs.MobileNo) errs.AdminPhone = zodErrs.MobileNo;
    }

    if (admin.Password !== admin.ConfirmPassword) {
      errs.ConfirmPassword = "Passwords do not match";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setError("Please fix the highlighted administrator details.");
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const goToStep = (target: WizardStep) => {
    if (target === step) return;
    if (target < step) {
      setError("");
      setStep(target);
      return;
    }
    if (step === 1 && !validateStep1()) return;
    if (target === 3 && !validateStep2()) return;
    setStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    if (!agreedTerms) {
      setError("Please agree to the Terms of Service and Privacy Policy.");
      return;
    }

    setSubmitting(true);
    try {
      let collegeSid = createdCollegeSid;

      // Step A: Create College (only once — skipped on retry if already created)
      if (!collegeSid) {
        const regRes = await trackedFetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...college,
            Phone: college.Phone.replace(/\D/g, ""),
            PlanSID: selectedPlan?.PlanSID,
          }),
        });
        const regData = await regRes.json();
        if (!regRes.ok) {
          setError(regData.error || "College registration failed");
          setSubmitting(false);
          return;
        }
        collegeSid = regData.college.CollegeSID;
        setCreatedCollegeSid(collegeSid);
      }

      // Upload optional college logo if plan includes custom branding
      if (selectedPlan?.FeatCustomBranding && pendingLogoFile && collegeSid) {
        const logoData = new FormData();
        logoData.append("collegeSid", collegeSid);
        logoData.append("file", pendingLogoFile);
        await fetch("/api/college/logo/onboarding", {
          method: "POST",
          body: logoData,
        }).catch(() => null);
      }

      // Step B: Create Primary Administrator account
      const adminRes = await trackedFetch("/api/auth/setup-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Name: adminFullName,
          Email: admin.Email.trim(),
          MobileNo: admin.Phone.replace(/\D/g, ""),
          Password: admin.Password,
          CollegeSID: collegeSid,
        }),
      });
      const adminData = await adminRes.json();
      if (!adminRes.ok) {
        setError(adminData.error || "Could not create administrator account.");
        setSubmitting(false);
        return;
      }

      navigate("/success");
    } catch {
      setError("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-8">
          <Link href="/" className="flex items-center">
            <img
              src="/Mentora.png"
              alt="Mentora"
              className="h-9 w-auto object-contain"
            />
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Already registered?
            </span>
            <Link href="/login">
              <Button variant="outline" size="sm">
                Sign In
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Wizard Layout */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[290px_1fr] lg:gap-12">
          {/* Left Sidebar: Stepper + Selected Plan Card */}
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Back to home
            </Link>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
                A simple start
              </p>
              <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-foreground">
                Your institution&apos;s next chapter.
              </h2>
            </div>

            {/* 3-Step Vertical Stepper */}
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
                            isCurrent
                              ? "text-foreground"
                              : isDone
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

            {/* Selected Plan Card (replaces "A little help along the way") */}
            <Card className="overflow-hidden rounded-2xl border-border bg-card shadow-sm">
              <div className="border-b border-border bg-primary/5 px-5 py-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                  <Sparkles className="size-3.5 text-primary" />
                  Selected Plan
                </div>
                <Badge
                  variant={selectedPlan && explicitSelection ? "default" : "secondary"}
                  className="text-[10px]"
                >
                  {selectedPlan
                    ? selectedPlan.CtaType === "TRY_FREE"
                      ? "Free Trial"
                      : "Selected"
                    : "Free"}
                </Badge>
              </div>
              <CardContent className="p-5 space-y-4">
                {selectedPlan ? (
                  <>
                    <div>
                      <h3 className="text-lg font-extrabold text-foreground">
                        {selectedPlan.Name}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {selectedPlan.BestFor}
                      </p>
                      <div className="mt-2.5 flex items-baseline gap-1">
                        <span className="text-2xl font-black text-foreground">
                          {formatNumericRupee(selectedPlan.PriceLabel || "0")}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {selectedPlan.CtaType === "TRY_FREE"
                            ? `/ ${getBillingDurationDays(selectedPlan.BillingPeriod)}-day pilot`
                            : getBillingSuffix(selectedPlan.BillingPeriod)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-3 text-xs">
                      <div>
                        <p className="text-muted-foreground">Institutes</p>
                        <p className="font-bold text-foreground">
                          {formatPlanLimit(selectedPlan.MaxInstitutes, "Inst", "Inst")}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Departments</p>
                        <p className="font-bold text-foreground">
                          {formatPlanLimit(selectedPlan.MaxDepartments, "Dept", "Depts")}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Students</p>
                        <p className="font-bold text-foreground">
                          {formatPlanLimit(selectedPlan.MaxStudents, "Student", "Students")}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Mentors</p>
                        <p className="font-bold text-foreground">
                          {formatPlanLimit(selectedPlan.MaxMentors, "Mentor", "Mentors")}
                        </p>
                      </div>
                    </div>

                    {includedFeatures.length > 0 && (
                      <div className="space-y-1.5 border-t border-border pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Included ({includedFeatures.length})
                        </p>
                        <ul className="space-y-1">
                          {includedFeatures.slice(0, 5).map((feat) => (
                            <li
                              key={feat}
                              className="flex items-center gap-2 text-xs text-foreground"
                            >
                              <Check className="size-3.5 shrink-0 text-emerald-600" />
                              <span className="truncate">{feat}</span>
                            </li>
                          ))}
                          {includedFeatures.length > 5 && (
                            <li className="text-[11px] text-muted-foreground pl-5">
                              +{includedFeatures.length - 5} more modules
                            </li>
                          )}
                        </ul>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-2.5">
                    <div>
                      <h3 className="text-lg font-extrabold text-foreground">
                        Free Plan
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Starter onboarding access — upgrade anytime from your Admin Plan &amp; Billing page.
                      </p>
                      <div className="mt-2.5 flex items-baseline gap-1">
                        <span className="text-2xl font-black text-foreground">₹0</span>
                        <span className="text-xs text-muted-foreground">/ free start</span>
                      </div>
                    </div>
                  </div>
                )}

                <Link
                  href="/#pricing"
                  className="block w-full rounded-lg border border-border bg-background py-2 text-center text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                >
                  Compare or change plan
                </Link>
              </CardContent>
            </Card>
          </aside>

          {/* Right Content Area */}
          <section className="min-w-0">
            <form onSubmit={handleFinalSubmit} noValidate className="space-y-6">
              {/* Step Heading */}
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
                    "Tell us a little about your institution and campus address. You can review everything before submitting."}
                  {step === 2 &&
                    "Add the administrator who will manage your institution's Mentora workspace."}
                  {step === 3 &&
                    "Make sure your institution and administrator details are correct before creating your account."}
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                  {error}
                </div>
              )}

              {/* STEP 1: INSTITUTION INFO & ADDRESS */}
              {step === 1 && (
                <div className="space-y-6">
                  <Card className="rounded-2xl">
                    <CardContent className="p-6 space-y-5">
                      <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                        <Building2 className="size-4 text-primary" />
                        Institution Information
                      </h2>

                      <div className="space-y-1.5">
                        <Label htmlFor="college-name">
                          Institution Name <RequiredStar />
                        </Label>
                        <Input
                          id="college-name"
                          placeholder="e.g. Darshan Institute of Engineering & Technology"
                          maxLength={150}
                          className={`h-11 ${fieldErrors.CollegeName ? "border-destructive" : ""}`}
                          value={college.CollegeName}
                          onChange={(e) => updateCollegeName(e.target.value)}
                        />
                        {fieldErrors.CollegeName && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.CollegeName}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="short-name">Short Display Name</Label>
                          <Input
                            id="short-name"
                            placeholder="e.g. Darshan"
                            maxLength={60}
                            className="h-11"
                            value={college.ShortName}
                            onChange={(e) =>
                              setCollege({ ...college, ShortName: e.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="college-code">
                            Institution Code <RequiredStar />
                          </Label>
                          <Input
                            id="college-code"
                            placeholder="e.g. DIET"
                            maxLength={30}
                            className={`h-11 uppercase ${fieldErrors.CollegeCode ? "border-destructive" : ""}`}
                            value={college.CollegeCode}
                            onChange={(e) => {
                              setCodeManuallyEdited(true);
                              setCollege({
                                ...college,
                                CollegeCode: e.target.value.toUpperCase(),
                              });
                            }}
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Auto-generated from name. You can edit it.
                          </p>
                          {fieldErrors.CollegeCode && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.CollegeCode}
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
                          value={college.InstitutionType}
                          onChange={(val) => {
                            const matched = universityTypes.find((t) => t.name === val);
                            setCollege({
                              ...college,
                              InstitutionType: val,
                              UniversityTypeID: matched?.id ?? undefined,
                            });
                          }}
                          placeholder="Select institution type..."
                          options={universityTypes.map((t) => ({
                            value: t.name,
                            label: t.name,
                            keywords: t.description || t.code,
                          }))}
                        />
                        {selectedTypeMeta && (
                          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pt-0.5">
                            <span>Selected Type:</span>
                            <Badge variant="secondary" className="font-semibold">
                              {selectedTypeMeta.name}
                            </Badge>
                            {selectedTypeMeta.description && (
                              <span>— {selectedTypeMeta.description}</span>
                            )}
                          </p>
                        )}
                        {fieldErrors.InstitutionType && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.InstitutionType}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="college-email">
                            Official College Email <RequiredStar />
                          </Label>
                          <Input
                            id="college-email"
                            type="email"
                            placeholder="info@college.edu.in"
                            maxLength={255}
                            className={`h-11 ${fieldErrors.Email ? "border-destructive" : ""}`}
                            value={college.Email}
                            onChange={(e) =>
                              setCollege({ ...college, Email: e.target.value })
                            }
                          />
                          {fieldErrors.Email && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.Email}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="college-phone">
                            College Phone Number <RequiredStar />
                          </Label>
                          <div className="flex">
                            <span className="inline-flex h-11 items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm font-semibold text-muted-foreground">
                              +91
                            </span>
                            <Input
                              id="college-phone"
                              type="tel"
                              inputMode="numeric"
                              maxLength={10}
                              placeholder="9876543210"
                              className={`h-11 rounded-l-none ${fieldErrors.Phone ? "border-destructive" : ""}`}
                              value={college.Phone}
                              onChange={(e) =>
                                setCollege({
                                  ...college,
                                  Phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                                })
                              }
                            />
                          </div>
                          {fieldErrors.Phone && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.Phone}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="website">Website (optional)</Label>
                        <Input
                          id="website"
                          type="url"
                          placeholder="e.g. https://www.college.edu.in"
                          maxLength={255}
                          className={`h-11 ${fieldErrors.Website ? "border-destructive" : ""}`}
                          value={college.Website}
                          onChange={(e) =>
                            setCollege({ ...college, Website: e.target.value })
                          }
                        />
                        {fieldErrors.Website && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.Website}
                          </p>
                        )}
                      </div>

                      {selectedPlan?.FeatCustomBranding && (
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
                        <Label htmlFor="addr1">
                          Address Line 1 <RequiredStar />
                        </Label>
                        <Input
                          id="addr1"
                          placeholder="Campus street address, landmark"
                          maxLength={200}
                          className={`h-11 ${fieldErrors.AddressLine1 ? "border-destructive" : ""}`}
                          value={college.AddressLine1}
                          onChange={(e) =>
                            setCollege({ ...college, AddressLine1: e.target.value })
                          }
                        />
                        {fieldErrors.AddressLine1 && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.AddressLine1}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="addr2">Address Line 2 (optional)</Label>
                        <Input
                          id="addr2"
                          placeholder="Area, building, or post office"
                          maxLength={200}
                          className="h-11"
                          value={college.AddressLine2}
                          onChange={(e) =>
                            setCollege({ ...college, AddressLine2: e.target.value })
                          }
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="city">
                            City <RequiredStar />
                          </Label>
                          <Input
                            id="city"
                            placeholder="e.g. Rajkot"
                            maxLength={100}
                            className={`h-11 ${fieldErrors.City ? "border-destructive" : ""}`}
                            value={college.City}
                            onChange={(e) =>
                              setCollege({ ...college, City: e.target.value })
                            }
                          />
                          {fieldErrors.City && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.City}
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
                            value={college.State}
                            onChange={(val) => {
                              const matched = states.find((s) => s.name === val);
                              setCollege({
                                ...college,
                                State: val,
                                StateID: matched?.id ?? undefined,
                              });
                            }}
                            placeholder="Select state..."
                            options={states.map((st) => ({
                              value: st.name,
                              label: st.name,
                              keywords: st.code,
                            }))}
                          />
                          {fieldErrors.State && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.State}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="pincode">
                            PIN Code <RequiredStar />
                          </Label>
                          <Input
                            id="pincode"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="e.g. 360004"
                            className={`h-11 ${fieldErrors.PinCode ? "border-destructive" : ""}`}
                            value={college.PinCode}
                            onChange={(e) =>
                              setCollege({
                                ...college,
                                PinCode: e.target.value.replace(/\D/g, "").slice(0, 6),
                              })
                            }
                          />
                          {fieldErrors.PinCode && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.PinCode}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="country">
                            Country <RequiredStar />
                          </Label>
                          <Input
                            id="country"
                            className="h-11 bg-muted/40"
                            value={college.Country}
                            onChange={(e) =>
                              setCollege({ ...college, Country: e.target.value })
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
                          This person will be the primary administrator for your institution.
                          We&apos;ll send a verification email to this address after you submit.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="first-name">
                            First Name <RequiredStar />
                          </Label>
                          <Input
                            id="first-name"
                            placeholder="e.g. Rajesh"
                            maxLength={50}
                            className={`h-11 ${fieldErrors.FirstName ? "border-destructive" : ""}`}
                            value={admin.FirstName}
                            onChange={(e) =>
                              setAdmin({ ...admin, FirstName: e.target.value })
                            }
                          />
                          {fieldErrors.FirstName && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.FirstName}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="middle-name">Middle Name</Label>
                          <Input
                            id="middle-name"
                            placeholder="e.g. Prasad"
                            maxLength={50}
                            className="h-11"
                            value={admin.MiddleName}
                            onChange={(e) =>
                              setAdmin({ ...admin, MiddleName: e.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="last-name">
                            Last Name <RequiredStar />
                          </Label>
                          <Input
                            id="last-name"
                            placeholder="e.g. Kumar"
                            maxLength={50}
                            className={`h-11 ${fieldErrors.LastName ? "border-destructive" : ""}`}
                            value={admin.LastName}
                            onChange={(e) =>
                              setAdmin({ ...admin, LastName: e.target.value })
                            }
                          />
                          {fieldErrors.LastName && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.LastName}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor="admin-email">
                            Email Address <RequiredStar />
                          </Label>
                          {college.Email && (
                            <button
                              type="button"
                              onClick={() =>
                                setAdmin({ ...admin, Email: college.Email })
                              }
                              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                            >
                              Use official college email
                            </button>
                          )}
                        </div>
                        <Input
                          id="admin-email"
                          type="email"
                          placeholder="admin@college.edu.in"
                          maxLength={255}
                          className={`h-11 ${fieldErrors.AdminEmail ? "border-destructive" : ""}`}
                          value={admin.Email}
                          onChange={(e) =>
                            setAdmin({ ...admin, Email: e.target.value })
                          }
                        />
                        {fieldErrors.AdminEmail && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.AdminEmail}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="admin-phone">
                          Phone Number <RequiredStar />
                        </Label>
                        <div className="flex">
                          <span className="inline-flex h-11 items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm font-semibold text-muted-foreground">
                            +91
                          </span>
                          <Input
                            id="admin-phone"
                            type="tel"
                            inputMode="numeric"
                            maxLength={10}
                            placeholder="9876543210"
                            className={`h-11 rounded-l-none ${fieldErrors.AdminPhone ? "border-destructive" : ""}`}
                            value={admin.Phone}
                            onChange={(e) =>
                              setAdmin({
                                ...admin,
                                Phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                              })
                            }
                          />
                        </div>
                        {fieldErrors.AdminPhone && (
                          <p className="text-xs font-medium text-destructive">
                            {fieldErrors.AdminPhone}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="admin-password">
                            Password <RequiredStar />
                          </Label>
                          <div className="relative">
                            <Input
                              id="admin-password"
                              type={showPassword ? "text" : "password"}
                              placeholder="Min 8 chars, strong password"
                              className={`h-11 pr-10 ${fieldErrors.Password ? "border-destructive" : ""}`}
                              value={admin.Password}
                              onChange={(e) =>
                                setAdmin({ ...admin, Password: e.target.value })
                              }
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                              aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                              {showPassword ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </button>
                          </div>
                          {fieldErrors.Password && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.Password}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="admin-confirm-password">
                            Confirm Password <RequiredStar />
                          </Label>
                          <div className="relative">
                            <Input
                              id="admin-confirm-password"
                              type={showConfirmPassword ? "text" : "password"}
                              placeholder="Re-enter password"
                              className={`h-11 pr-10 ${fieldErrors.ConfirmPassword ? "border-destructive" : ""}`}
                              value={admin.ConfirmPassword}
                              onChange={(e) =>
                                setAdmin({
                                  ...admin,
                                  ConfirmPassword: e.target.value,
                                })
                              }
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                              aria-label={
                                showConfirmPassword ? "Hide password" : "Show password"
                              }
                            >
                              {showConfirmPassword ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </button>
                          </div>
                          {fieldErrors.ConfirmPassword && (
                            <p className="text-xs font-medium text-destructive">
                              {fieldErrors.ConfirmPassword}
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

              {/* STEP 3: REVIEW & SUBMIT */}
              {step === 3 && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4 text-xs text-foreground">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                    <p className="leading-relaxed">
                      Please review your information carefully. Clicking{" "}
                      <strong>Submit Registration</strong> creates your institution workspace and
                      sends a verification link to your admin email.
                    </p>
                  </div>

                  {/* Institution Summary */}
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
                          <dd className="font-semibold text-foreground">
                            {college.CollegeName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Short Display Name</dt>
                          <dd className="font-semibold text-foreground">
                            {college.ShortName || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Institution Code</dt>
                          <dd className="font-semibold font-mono text-foreground">
                            {college.CollegeCode}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Institution Type</dt>
                          <dd className="font-semibold text-foreground">
                            {college.InstitutionType}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Official Email</dt>
                          <dd className="font-semibold text-foreground">
                            {college.Email}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Phone</dt>
                          <dd className="font-semibold text-foreground">
                            +91 {college.Phone}
                          </dd>
                        </div>
                        {college.Website && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted-foreground">Website</dt>
                            <dd className="font-semibold text-foreground">
                              {college.Website}
                            </dd>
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

                  {/* Address Summary */}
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
                          <dd className="font-semibold text-foreground">
                            {college.AddressLine1}
                          </dd>
                        </div>
                        {college.AddressLine2 && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted-foreground">Address Line 2</dt>
                            <dd className="font-semibold text-foreground">
                              {college.AddressLine2}
                            </dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-xs text-muted-foreground">City</dt>
                          <dd className="font-semibold text-foreground">{college.City}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">State</dt>
                          <dd className="font-semibold text-foreground">{college.State}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">PIN Code</dt>
                          <dd className="font-semibold text-foreground">
                            {college.PinCode}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Country</dt>
                          <dd className="font-semibold text-foreground">
                            {college.Country}
                          </dd>
                        </div>
                      </dl>
                    </CardContent>
                  </Card>

                  {/* Admin Account Summary */}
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
                          <dd className="font-semibold text-foreground">
                            {adminFullName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Email</dt>
                          <dd className="font-semibold text-foreground">{admin.Email}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Phone</dt>
                          <dd className="font-semibold text-foreground">
                            +91 {admin.Phone}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Selected Plan</dt>
                          <dd className="font-semibold text-foreground">
                            {selectedPlan ? selectedPlan.Name : "Free Plan"}
                          </dd>
                        </div>
                      </dl>
                    </CardContent>
                  </Card>

                  <label className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      className="mt-0.5 size-4 rounded border-input accent-primary cursor-pointer"
                    />
                    <span className="text-muted-foreground">
                      I agree to the{" "}
                      <Link href="#" className="font-semibold text-foreground hover:underline">
                        Terms of Service
                      </Link>{" "}
                      and{" "}
                      <Link href="#" className="font-semibold text-foreground hover:underline">
                        Privacy Policy
                      </Link>
                      .
                    </span>
                  </label>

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
                          Submitting...
                        </>
                      ) : (
                        <>
                          Submit Registration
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

      <footer className="mt-10 w-full border-t border-border bg-card py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row sm:px-8">
          <p>© 2026 Mentora. All rights reserved.</p>
          <p>
            Need help registering?{" "}
            <Link href="/#book-demo" className="font-semibold text-foreground hover:underline">
              Contact us
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
