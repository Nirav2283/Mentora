"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bell,
  Building2,
  CreditCard,
  Database,
  Download,
  GraduationCap,
  Key,
  Loader2,
  Lock,
  Save,
  UserCircle,
} from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { Textarea } from "@/app/components/ui/textarea";
import { Badge } from "@/app/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/app/components/ui/alert-dialog";
import { ThemedSelect } from "@/app/components/ui/themed-select";
import { ProfilePhotoUploader } from "@/app/components/ProfilePhotoUploader";
import { CollegeLogoUploader } from "@/app/components/CollegeLogoUploader";
import { trackedFetch } from "@/app/lib/trackedFetch";
import type { StateOption, UniversityTypeOption } from "@/app/lib/collegeLookups";

type SettingsTab =
  | "institution"
  | "account"
  | "academic"
  | "notifications"
  | "data";

export interface AdminSettingsProps {
  institution: {
    collegeName: string;
    shortName: string;
    collegeCode: string;
    institutionType: string;
    universityTypeId: number | null;
    website: string;
    email: string;
    phone: string;
    addressLine1: string;
    addressLine2: string;
    city: string;
    state: string;
    stateId: number | null;
    pinCode: string;
    country: string;
    logoUrl: string | null;
  };
  account: {
    userSid: string;
    name: string;
    email: string;
    mobileNo: string;
    profileImageUrl: string | null;
    hasPassword: boolean;
  };
  preferences: {
    academicYear: string;
    semesterCycle: "Odd" | "Even";
    maxSemester: number;
    mentoringFrequencyDays: number;
    attendanceThresholdPct: number;
    highStressAlertEnabled: boolean;
    defaultWhatsappLanguage: "English" | "Hindi" | "Gujarati";
    emailRemindersEnabled: boolean;
    reminderLeadDays: number;
    sendWelcomeEmailOnAdd: boolean;
    replyToEmail: string;
    emailSignature: string;
    legalBillingName: string;
    billingEmail: string;
    gstin: string;
    billingAddress: string;
    billingState: string;
    billingPinCode: string;
  };
  entitlements: {
    planName: string | null;
    canUseCustomBranding: boolean;
    canUseWhatsapp: boolean;
    canUseEmailReminders: boolean;
  };
  counts: {
    students: number;
    mentors: number;
    assignments: number;
    sessions: number;
  };
  universityTypes: UniversityTypeOption[];
  states: StateOption[];
}

const TABS: Array<{ id: SettingsTab; label: string; icon: React.ElementType }> = [
  { id: "institution", label: "Institution Profile", icon: Building2 },
  { id: "account", label: "Account & Security", icon: UserCircle },
  { id: "academic", label: "Academic & Mentoring", icon: GraduationCap },
  { id: "notifications", label: "Notifications & Billing", icon: Bell },
  { id: "data", label: "Data Export & Danger Zone", icon: Database },
];

function RequiredStar() {
  return (
    <span className="ml-0.5 font-semibold text-red-600" aria-hidden="true">
      *
    </span>
  );
}

export function AdminSettingsClient({
  institution: initialInstitution,
  account: initialAccount,
  preferences: initialPrefs,
  entitlements,
  counts,
  universityTypes,
  states,
}: AdminSettingsProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SettingsTab>("institution");
  const [savingSection, setSavingSection] = useState<string | null>(null);

  const [inst, setInst] = useState(initialInstitution);
  const [acc, setAcc] = useState(initialAccount);
  const [prefs, setPrefs] = useState(initialPrefs);

  const [closureReason, setClosureReason] = useState("");
  const [submittingClosure, setSubmittingClosure] = useState(false);
  const [closureOpen, setClosureOpen] = useState(false);

  const selectedTypeMeta = useMemo(
    () =>
      universityTypes.find((t) => t.name === inst.institutionType) || null,
    [universityTypes, inst.institutionType]
  );

  const patchSection = async (section: string, payload: Record<string, unknown>) => {
    setSavingSection(section);
    try {
      const res = await trackedFetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, ...payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to save settings.");
        return;
      }
      toast.success(data.message || "Settings saved.");
      router.refresh();
    } catch {
      toast.error("Network error while saving settings.");
    } finally {
      setSavingSection(null);
    }
  };

  const handleClosureSubmit = async () => {
    if (closureReason.trim().length < 5) {
      toast.error("Please provide a brief reason (at least 5 characters).");
      return;
    }
    setSubmittingClosure(true);
    try {
      const res = await trackedFetch("/api/admin/settings/closure-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: closureReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not submit cancellation request.");
        return;
      }
      toast.success(data.message);
      setClosureReason("");
      setClosureOpen(false);
    } catch {
      toast.error("Network error while submitting request.");
    } finally {
      setSubmittingClosure(false);
    }
  };

  return (
    <div className="w-full space-y-6 animate-fade-in pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your institution profile, branding, account security, mentoring defaults, notifications, and data exports.
        </p>
      </div>

      {/* Tabs Bar */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-muted/40 p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer sm:text-sm ${
                isActive
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: INSTITUTION PROFILE */}
      {activeTab === "institution" && (
        <div className="space-y-6">
          {/* Branding / Logo */}
          <Card className="rounded-2xl">
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-base">Institution Logo &amp; Branding</CardTitle>
              <CardDescription>
                Displayed across Admin, Mentor, and Student sidebars when included in your plan.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              {entitlements.canUseCustomBranding ? (
                <CollegeLogoUploader
                  immediate
                  initialLogoUrl={inst.logoUrl}
                />
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <Lock className="size-4 text-muted-foreground" />
                      Custom College Branding Not Included
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Not included in your {entitlements.planName || "current"} plan. Upgrade to replace the sidebar header logo with your own institution crest or wordmark.
                    </p>
                  </div>
                  <Link href="/admin/subscription">
                    <Button variant="outline" size="sm">
                      View Plan &amp; Upgrade
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Institution Details Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void patchSection("institution", {
                collegeName: inst.collegeName,
                shortName: inst.shortName,
                institutionType: inst.institutionType,
                universityTypeId: inst.universityTypeId,
                website: inst.website,
                email: inst.email,
                phone: inst.phone,
                addressLine1: inst.addressLine1,
                addressLine2: inst.addressLine2,
                city: inst.city,
                state: inst.state,
                stateId: inst.stateId,
                pinCode: inst.pinCode,
                country: inst.country,
              });
            }}
            className="space-y-6"
          >
            <Card className="rounded-2xl">
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-base">Institution Details</CardTitle>
                <CardDescription>
                  Update your college identity, contact information, and structured campus address.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="set-college-name">
                      College / Institution Name <RequiredStar />
                    </Label>
                    <Input
                      id="set-college-name"
                      required
                      value={inst.collegeName}
                      onChange={(e) =>
                        setInst({ ...inst, collegeName: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-college-code">College Code</Label>
                    <Input
                      id="set-college-code"
                      value={inst.collegeCode}
                      disabled
                      className="bg-muted font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-short-name">Short Display Name</Label>
                    <Input
                      id="set-short-name"
                      placeholder="e.g. Darshan"
                      value={inst.shortName}
                      onChange={(e) =>
                        setInst({ ...inst, shortName: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Institution Type</Label>
                    <ThemedSelect
                      searchable
                      searchPlaceholder="Search university type..."
                      value={inst.institutionType}
                      onChange={(val) => {
                        const matched = universityTypes.find((t) => t.name === val);
                        setInst({
                          ...inst,
                          institutionType: val,
                          universityTypeId: matched?.id ?? null,
                        });
                      }}
                      placeholder="Select institution type..."
                      options={universityTypes.map((t) => ({
                        value: t.name,
                        label: t.name,
                        keywords: t.description || t.code,
                      }))}
                    />
                    {selectedTypeMeta?.description && (
                      <p className="text-[11px] text-muted-foreground">
                        {selectedTypeMeta.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-inst-email">
                      Official Email <RequiredStar />
                    </Label>
                    <Input
                      id="set-inst-email"
                      type="email"
                      required
                      value={inst.email}
                      onChange={(e) => setInst({ ...inst, email: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-inst-phone">Phone Number</Label>
                    <Input
                      id="set-inst-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="9876543210"
                      value={inst.phone}
                      onChange={(e) =>
                        setInst({
                          ...inst,
                          phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-website">Website</Label>
                    <Input
                      id="set-website"
                      type="url"
                      placeholder="https://www.college.edu.in"
                      value={inst.website}
                      onChange={(e) => setInst({ ...inst, website: e.target.value })}
                    />
                  </div>
                </div>

                <div className="border-t border-border pt-5 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Campus Address
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="set-addr1">Address Line 1</Label>
                      <Input
                        id="set-addr1"
                        value={inst.addressLine1}
                        onChange={(e) =>
                          setInst({ ...inst, addressLine1: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="set-addr2">Address Line 2</Label>
                      <Input
                        id="set-addr2"
                        value={inst.addressLine2}
                        onChange={(e) =>
                          setInst({ ...inst, addressLine2: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="set-city">City</Label>
                      <Input
                        id="set-city"
                        value={inst.city}
                        onChange={(e) => setInst({ ...inst, city: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>State</Label>
                      <ThemedSelect
                        searchable
                        searchPlaceholder="Search state..."
                        value={inst.state}
                        onChange={(val) => {
                          const matched = states.find((s) => s.name === val);
                          setInst({
                            ...inst,
                            state: val,
                            stateId: matched?.id ?? null,
                          });
                        }}
                        placeholder="Select state..."
                        options={states.map((s) => ({
                          value: s.name,
                          label: s.name,
                          keywords: s.code,
                        }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="set-pin">PIN Code</Label>
                      <Input
                        id="set-pin"
                        inputMode="numeric"
                        maxLength={6}
                        value={inst.pinCode}
                        onChange={(e) =>
                          setInst({
                            ...inst,
                            pinCode: e.target.value.replace(/\D/g, "").slice(0, 6),
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="set-country">Country</Label>
                      <Input
                        id="set-country"
                        value={inst.country}
                        onChange={(e) =>
                          setInst({ ...inst, country: e.target.value })
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end border-t border-border pt-4">
                  <Button
                    type="submit"
                    disabled={savingSection === "institution"}
                    className="gap-2"
                  >
                    {savingSection === "institution" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Save Institution Profile
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </div>
      )}

      {/* TAB 2: MY ACCOUNT & SECURITY */}
      {activeTab === "account" && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void patchSection("account", {
                name: acc.name,
                email: acc.email,
                mobileNo: acc.mobileNo,
              });
            }}
          >
            <Card className="rounded-2xl">
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-base">Admin Profile</CardTitle>
                <CardDescription>
                  Update your display name, profile photo, and contact details.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <ProfilePhotoUploader
                  name={acc.name || "Admin"}
                  userSid={acc.userSid}
                  initialImageUrl={acc.profileImageUrl}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-acc-name">
                      Full Name <RequiredStar />
                    </Label>
                    <Input
                      id="set-acc-name"
                      required
                      value={acc.name}
                      onChange={(e) => setAcc({ ...acc, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-acc-email">
                      Email Address <RequiredStar />
                    </Label>
                    <Input
                      id="set-acc-email"
                      type="email"
                      required
                      value={acc.email}
                      onChange={(e) => setAcc({ ...acc, email: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-acc-phone">Mobile Number</Label>
                    <Input
                      id="set-acc-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="9876543210"
                      value={acc.mobileNo}
                      onChange={(e) =>
                        setAcc({
                          ...acc,
                          mobileNo: e.target.value.replace(/\D/g, "").slice(0, 10),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-border pt-4">
                  <Button
                    type="submit"
                    disabled={savingSection === "account"}
                    className="gap-2"
                  >
                    {savingSection === "account" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Save Account
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>

          <Card className="rounded-2xl">
            <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h3 className="flex items-center gap-2 font-semibold text-foreground">
                  <Key className="size-4 text-primary" />
                  Password &amp; Sign-In Method
                </h3>
                <p className="text-xs text-muted-foreground">
                  {acc.hasPassword
                    ? "Password sign-in is enabled. You can also sign in with Google or Email OTP."
                    : "You currently sign in with Google or Email OTP. Set a password if you'd like direct password login."}
                </p>
              </div>
              <Link href="/admin/change-password">
                <Button variant="outline" size="sm" className="gap-2">
                  <Key className="size-4" />
                  {acc.hasPassword ? "Change Password" : "Set Password"}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: ACADEMIC & MENTORING DEFAULTS */}
      {activeTab === "academic" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void patchSection("academic", {
              academicYear: prefs.academicYear,
              semesterCycle: prefs.semesterCycle,
              maxSemester: Number(prefs.maxSemester),
              mentoringFrequencyDays: Number(prefs.mentoringFrequencyDays),
              attendanceThresholdPct: Number(prefs.attendanceThresholdPct),
              highStressAlertEnabled: prefs.highStressAlertEnabled,
              defaultWhatsappLanguage: prefs.defaultWhatsappLanguage,
            });
          }}
        >
          <Card className="rounded-2xl">
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-base">Academic &amp; Mentoring Defaults</CardTitle>
              <CardDescription>
                Standard defaults used across batch promotion, attendance monitoring, and alerts.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="set-ay">
                    Current Academic Year <RequiredStar />
                  </Label>
                  <Input
                    id="set-ay"
                    placeholder="e.g. 2026-27"
                    required
                    value={prefs.academicYear}
                    onChange={(e) =>
                      setPrefs({ ...prefs, academicYear: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Semester Cycle</Label>
                  <ThemedSelect
                    value={prefs.semesterCycle}
                    onChange={(val) =>
                      setPrefs({
                        ...prefs,
                        semesterCycle: val === "Even" ? "Even" : "Odd",
                      })
                    }
                    options={[
                      { value: "Odd", label: "Odd Semester (1, 3, 5, 7)" },
                      { value: "Even", label: "Even Semester (2, 4, 6, 8)" },
                    ]}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-max-sem">Max Semester (Graduation)</Label>
                  <Input
                    id="set-max-sem"
                    type="number"
                    min={1}
                    max={12}
                    value={prefs.maxSemester}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        maxSemester: Number(e.target.value) || 8,
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Default Mentoring Frequency</Label>
                  <ThemedSelect
                    value={String(prefs.mentoringFrequencyDays)}
                    onChange={(val) =>
                      setPrefs({
                        ...prefs,
                        mentoringFrequencyDays: Number(val) || 30,
                      })
                    }
                    options={[
                      { value: "15", label: "Every 15 days" },
                      { value: "30", label: "Every 30 days (Monthly)" },
                      { value: "45", label: "Every 45 days" },
                      { value: "60", label: "Every 60 days" },
                    ]}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-att-threshold">
                    Low Attendance Threshold (%)
                  </Label>
                  <Input
                    id="set-att-threshold"
                    type="number"
                    min={1}
                    max={100}
                    value={prefs.attendanceThresholdPct}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        attendanceThresholdPct: Number(e.target.value) || 75,
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-2">
                    Default WhatsApp Language
                    {!entitlements.canUseWhatsapp && (
                      <Badge variant="secondary" className="text-[10px]">
                        Upgrade
                      </Badge>
                    )}
                  </Label>
                  <ThemedSelect
                    disabled={!entitlements.canUseWhatsapp}
                    value={prefs.defaultWhatsappLanguage}
                    onChange={(val) =>
                      setPrefs({
                        ...prefs,
                        defaultWhatsappLanguage:
                          val === "Hindi" || val === "Gujarati" ? val : "English",
                      })
                    }
                    options={[
                      { value: "English", label: "English" },
                      { value: "Hindi", label: "हिन्दी (Hindi)" },
                      { value: "Gujarati", label: "ગુજરાતી (Gujarati)" },
                    ]}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/20 p-4">
                <input
                  type="checkbox"
                  checked={prefs.highStressAlertEnabled}
                  onChange={(e) =>
                    setPrefs({ ...prefs, highStressAlertEnabled: e.target.checked })
                  }
                  className="mt-0.5 size-4 rounded border-border accent-primary"
                />
                <span>
                  <span className="block text-sm font-semibold text-foreground">
                    High-Stress &amp; Absence Escalation Alerts
                  </span>
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    Automatically highlight and notify when a mentor logs a student as HIGH stress or ABSENT.
                  </span>
                </span>
              </label>

              <div className="flex justify-end border-t border-border pt-4">
                <Button
                  type="submit"
                  disabled={savingSection === "academic"}
                  className="gap-2"
                >
                  {savingSection === "academic" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Save className="size-4" />
                  )}
                  Save Academic Defaults
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* TAB 4: NOTIFICATIONS & BILLING DETAILS */}
      {activeTab === "notifications" && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void patchSection("notifications", {
                emailRemindersEnabled: prefs.emailRemindersEnabled,
                reminderLeadDays: Number(prefs.reminderLeadDays),
                sendWelcomeEmailOnAdd: prefs.sendWelcomeEmailOnAdd,
                replyToEmail: prefs.replyToEmail,
                emailSignature: prefs.emailSignature,
              });
            }}
          >
            <Card className="rounded-2xl">
              <CardHeader className="border-b pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bell className="size-4 text-primary" />
                  Notification &amp; Email Preferences
                </CardTitle>
                <CardDescription>
                  Control reminder timing, onboarding emails, and default sender metadata.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/20 p-4">
                    <input
                      type="checkbox"
                      checked={prefs.emailRemindersEnabled}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          emailRemindersEnabled: e.target.checked,
                        })
                      }
                      className="mt-0.5 size-4 rounded border-border accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-foreground">
                        Email Mentoring Reminders
                      </span>
                      <span className="block text-xs text-muted-foreground mt-0.5">
                        Enable automated reminder dispatches for upcoming sessions.
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/20 p-4">
                    <input
                      type="checkbox"
                      checked={prefs.sendWelcomeEmailOnAdd}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          sendWelcomeEmailOnAdd: e.target.checked,
                        })
                      }
                      className="mt-0.5 size-4 rounded border-border accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-foreground">
                        Send Welcome Email on Manual Add
                      </span>
                      <span className="block text-xs text-muted-foreground mt-0.5">
                        Default checked state for invite email when adding a student or mentor.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Reminder Lead Time</Label>
                    <ThemedSelect
                      value={String(prefs.reminderLeadDays)}
                      onChange={(val) =>
                        setPrefs({ ...prefs, reminderLeadDays: Number(val) || 2 })
                      }
                      options={[
                        { value: "1", label: "1 day before session" },
                        { value: "2", label: "2 days before session" },
                        { value: "3", label: "3 days before session" },
                        { value: "5", label: "5 days before session" },
                        { value: "7", label: "7 days before session" },
                      ]}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-reply-to">Reply-To / Support Email</Label>
                    <Input
                      id="set-reply-to"
                      type="email"
                      placeholder="mentoring@college.edu.in"
                      value={prefs.replyToEmail}
                      onChange={(e) =>
                        setPrefs({ ...prefs, replyToEmail: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="set-sig">Email Signature (Optional)</Label>
                  <Textarea
                    id="set-sig"
                    rows={3}
                    maxLength={500}
                    placeholder="e.g. Regards, Mentoring Cell — XYZ Institute of Technology"
                    value={prefs.emailSignature}
                    onChange={(e) =>
                      setPrefs({ ...prefs, emailSignature: e.target.value })
                    }
                  />
                </div>

                <div className="flex justify-end border-t border-border pt-4">
                  <Button
                    type="submit"
                    disabled={savingSection === "notifications"}
                    className="gap-2"
                  >
                    {savingSection === "notifications" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Save Notifications
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void patchSection("billing", {
                legalBillingName: prefs.legalBillingName,
                billingEmail: prefs.billingEmail,
                gstin: prefs.gstin,
                billingAddress: prefs.billingAddress,
                billingState: prefs.billingState,
                billingPinCode: prefs.billingPinCode,
              });
            }}
          >
            <Card className="rounded-2xl">
              <CardHeader className="border-b pb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CreditCard className="size-4 text-primary" />
                    Billing &amp; Tax Details
                  </CardTitle>
                  <CardDescription>
                    Trust / Society and GST details used on future invoices.
                  </CardDescription>
                </div>
                <Link href="/admin/subscription">
                  <Button type="button" variant="outline" size="sm">
                    Open Plan &amp; Billing
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="set-legal-name">Legal Billing Name (Trust / Society)</Label>
                    <Input
                      id="set-legal-name"
                      placeholder="e.g. ABC Education Trust"
                      value={prefs.legalBillingName}
                      onChange={(e) =>
                        setPrefs({ ...prefs, legalBillingName: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-gstin">GSTIN (Optional)</Label>
                    <Input
                      id="set-gstin"
                      maxLength={15}
                      placeholder="24AAAAA0000A1Z5"
                      className="uppercase font-mono"
                      value={prefs.gstin}
                      onChange={(e) =>
                        setPrefs({ ...prefs, gstin: e.target.value.toUpperCase() })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-bill-email">Billing Email</Label>
                    <Input
                      id="set-bill-email"
                      type="email"
                      placeholder="accounts@college.edu.in"
                      value={prefs.billingEmail}
                      onChange={(e) =>
                        setPrefs({ ...prefs, billingEmail: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-bill-addr">Billing Address</Label>
                    <Input
                      id="set-bill-addr"
                      value={prefs.billingAddress}
                      onChange={(e) =>
                        setPrefs({ ...prefs, billingAddress: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Billing State</Label>
                    <ThemedSelect
                      searchable
                      searchPlaceholder="Search state..."
                      value={prefs.billingState}
                      onChange={(val) =>
                        setPrefs({ ...prefs, billingState: val })
                      }
                      placeholder="Select state..."
                      options={states.map((s) => ({
                        value: s.name,
                        label: s.name,
                        keywords: s.code,
                      }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-bill-pin">Billing PIN Code</Label>
                    <Input
                      id="set-bill-pin"
                      inputMode="numeric"
                      maxLength={6}
                      value={prefs.billingPinCode}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          billingPinCode: e.target.value.replace(/\D/g, "").slice(0, 6),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-border pt-4">
                  <Button
                    type="submit"
                    disabled={savingSection === "billing"}
                    className="gap-2"
                  >
                    {savingSection === "billing" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Save Billing Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </div>
      )}

      {/* TAB 5: DATA EXPORT & DANGER ZONE */}
      {activeTab === "data" && (
        <div className="space-y-6">
          <Card className="rounded-2xl">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Download className="size-4 text-primary" />
                Export College Data (CSV)
              </CardTitle>
              <CardDescription>
                Download complete backups of your college records for NAAC/NBA reviews or archival.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  {
                    type: "students",
                    title: "Students Roster",
                    count: counts.students,
                    desc: "Enrollment, contact, institute, department, semester & status.",
                  },
                  {
                    type: "mentors",
                    title: "Mentors Directory",
                    count: counts.mentors,
                    desc: "Faculty names, emails, phones, departments & qualifications.",
                  },
                  {
                    type: "assignments",
                    title: "Mentor Assignments",
                    count: counts.assignments,
                    desc: "Historical and active student-mentor pairings with dates.",
                  },
                  {
                    type: "sessions",
                    title: "Mentoring Sessions Log",
                    count: counts.sessions,
                    desc: "Dates, attendance, stress levels, agendas & mentor feedback.",
                  },
                ].map((item) => (
                  <div
                    key={item.type}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/20 p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {item.title}
                        </p>
                        <Badge variant="secondary" className="text-[10px]">
                          {item.count.toLocaleString("en-IN")}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.desc}
                      </p>
                    </div>
                    <a href={`/api/admin/settings/export?type=${item.type}`} download>
                      <Button type="button" variant="outline" size="sm" className="gap-1.5 shrink-0">
                        <Download className="size-3.5" />
                        CSV
                      </Button>
                    </a>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-destructive/40">
            <CardHeader className="border-b border-destructive/20 pb-4">
              <CardTitle className="flex items-center gap-2 text-base text-destructive">
                <AlertTriangle className="size-4" />
                Danger Zone
              </CardTitle>
              <CardDescription>
                Request subscription cancellation or workspace closure. No data is deleted automatically.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Request Subscription Cancellation
                </p>
                <p className="text-xs text-muted-foreground">
                  Sends a formal request to Mentora support. Your records stay safely retained for 90 days after closure.
                </p>
              </div>
              <AlertDialog open={closureOpen} onOpenChange={setClosureOpen}>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="destructive" size="sm" className="shrink-0">
                    Request Cancellation
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Request Subscription Cancellation</AlertDialogTitle>
                    <AlertDialogDescription>
                      Tell us briefly why you would like to cancel or close{" "}
                      <strong>{inst.collegeName}</strong>. Mentora support will follow up by email before taking any action.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <div className="px-6 py-4">
                    <Textarea
                      rows={3}
                      placeholder="Reason for cancellation request..."
                      value={closureReason}
                      onChange={(e) => setClosureReason(e.target.value)}
                    />
                  </div>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={submittingClosure}>
                      Keep Workspace
                    </AlertDialogCancel>
                    <AlertDialogAction
                      disabled={submittingClosure}
                      onClick={(e) => {
                        e.preventDefault();
                        void handleClosureSubmit();
                      }}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {submittingClosure ? "Submitting..." : "Submit Request"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
