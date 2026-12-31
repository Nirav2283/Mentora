"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronUp, Sparkles, X } from "lucide-react";
import {
  AI_FEATURE_OPTIONS,
  MENTORA_FEATURE_OPTIONS,
  formatNumericRupee,
  formatPlanLimit,
  getYearlyPricing,
  type SubscriptionPlanDTO,
} from "@/app/lib/planSchema";

interface PricingComparisonProps {
  plans: SubscriptionPlanDTO[];
}

const BILLING_TABS: Array<{ id: "Monthly" | "Yearly"; label: string }> = [
  { id: "Monthly", label: "Monthly" },
  { id: "Yearly", label: "Yearly" },
];

const ALL_FEATURE_ITEMS = [
  ...MENTORA_FEATURE_OPTIONS.map((f) => ({ ...f, isAi: false })),
  ...AI_FEATURE_OPTIONS.map((f) => ({ ...f, isAi: true })),
];

const LIMIT_ROWS: Array<{
  label: string;
  render: (plan: SubscriptionPlanDTO) => string;
}> = [
  {
    label: "Institutes",
    render: (p) => formatPlanLimit(p.MaxInstitutes, "Institute", "Institutes"),
  },
  {
    label: "Departments",
    render: (p) =>
      formatPlanLimit(p.MaxDepartments, "Department", "Departments"),
  },
  {
    label: "Students",
    render: (p) => formatPlanLimit(p.MaxStudents, "Student", "Students"),
  },
  {
    label: "Mentors",
    render: (p) => formatPlanLimit(p.MaxMentors, "Mentor", "Mentors"),
  },
];

function GreenCheck({ size = "sm" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "size-[18px]" : "size-5";
  const icon = size === "sm" ? "size-3" : "size-3.5";
  return (
    <span
      className={`inline-flex shrink-0 ${box} items-center justify-center rounded-full text-white`}
      style={{ backgroundColor: "#16a34a" }}
      aria-hidden="true"
    >
      <Check className={`${icon} stroke-[3]`} />
    </span>
  );
}

function StatusMark({ enabled }: { enabled: boolean }) {
  if (enabled) {
    return (
      <span
        className="inline-flex shrink-0 size-5 items-center justify-center rounded-full text-white"
        style={{ backgroundColor: "#16a34a" }}
        aria-label="Included"
      >
        <Check className="size-3 stroke-[2.75]" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span
      className="inline-flex shrink-0 size-5 items-center justify-center rounded-full text-white"
      style={{ backgroundColor: "#ef4444" }}
      aria-label="Not included"
    >
      <X className="size-3 stroke-[2.75]" aria-hidden="true" />
    </span>
  );
}

function isFreePlan(plan: SubscriptionPlanDTO): boolean {
  if (plan.CtaType === "TRY_FREE") return true;
  const numeric = Number(String(plan.PriceLabel || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(numeric) && numeric === 0;
}

function getPlanKicker(
  plan: SubscriptionPlanDTO,
  index: number,
  total: number
): string {
  if (plan.IsPopular) return "BEST VALUE";
  if (isFreePlan(plan)) return "STARTER PILOT";
  if (index === total - 1 && total >= 3) return "COMPLETE SUITE";
  return "GROWING CAMPUSES";
}

function formatCapacityBullet(
  limit: number | null | undefined,
  singular: string,
  plural: string
): string {
  if (!limit || limit < 0) return `Unlimited ${plural}`;
  return formatPlanLimit(limit, singular, plural);
}

function getStudentCapacityText(plan: SubscriptionPlanDTO): string {
  if (!plan.MaxStudents || plan.MaxStudents < 0) {
    return "Unlimited students";
  }
  return `Up to ${plan.MaxStudents.toLocaleString("en-IN")} students`;
}

function getSecondaryCapacityNote(
  plan: SubscriptionPlanDTO,
  billingView: "Monthly" | "Yearly"
): string {
  if (isFreePlan(plan)) {
    const isWeekly = plan.BillingPeriod?.toLowerCase().includes("week");
    return isWeekly
      ? "7-day pilot · No credit card required"
      : "No credit card required";
  }
  const inst =
    !plan.MaxInstitutes || plan.MaxInstitutes < 0
      ? "Unlimited institutes"
      : `${plan.MaxInstitutes} inst.`;
  const dept =
    !plan.MaxDepartments || plan.MaxDepartments < 0
      ? "Unlimited depts."
      : `${plan.MaxDepartments} depts.`;
  const ment =
    !plan.MaxMentors || plan.MaxMentors < 0
      ? "Unlimited mentors"
      : `${plan.MaxMentors} mentors`;
  const billed = billingView === "Yearly" ? "Billed yearly" : "Billed monthly";
  return `${inst} · ${dept} · ${ment} (${billed})`;
}

function isLimitHigher(
  current: number | null | undefined,
  prev: number | null | undefined
): boolean {
  const cUnlimited = !current || current < 0;
  const pUnlimited = !prev || prev < 0;
  if (cUnlimited && !pUnlimited) return true;
  if (!cUnlimited && !pUnlimited) return current > prev;
  return false;
}

function PlanCtaButton({
  plan,
}: {
  plan: SubscriptionPlanDTO;
}) {
  const isTryFree = plan.CtaType === "TRY_FREE";
  const useAccent = isTryFree || plan.IsPopular;

  const className =
    "inline-flex w-full items-center justify-center rounded-lg px-4 py-3 text-sm font-semibold transition-all hover:-translate-y-0.5 cursor-pointer shadow-xs";

  const style: React.CSSProperties = useAccent
    ? {
        backgroundColor: "var(--m-accent)",
        color: "var(--m-accent-ink)",
      }
    : {
        backgroundColor: "var(--m-ink)",
        color: "#ffffff",
      };

  if (isTryFree) {
    return (
      <Link
        href={`/register?plan=${encodeURIComponent(plan.PlanSID)}`}
        className={className}
        style={style}
      >
        Get Started
      </Link>
    );
  }

  return (
    <a
      href="#book-demo"
      onClick={() => {
        window.dispatchEvent(
          new CustomEvent("mentora:select-demo-plan", {
            detail: { planName: plan.Name },
          })
        );
      }}
      className={className}
      style={style}
    >
      Book a Demo
    </a>
  );
}

function PlanPriceBlock({
  plan,
  billingView,
}: {
  plan: SubscriptionPlanDTO;
  billingView: "Monthly" | "Yearly";
}) {
  const isWeekly = plan.BillingPeriod?.toLowerCase().includes("week");
  const free = isFreePlan(plan);

  if (isWeekly) {
    return (
      <div className="flex flex-wrap items-baseline gap-1">
        <span
          className="m-tabular text-4xl font-bold tracking-tight"
          style={{ color: "var(--m-ink)" }}
        >
          {formatNumericRupee(plan.PriceLabel)}
        </span>
        <span
          className="text-sm font-medium"
          style={{ color: "var(--m-muted)" }}
        >
          /week
        </span>
      </div>
    );
  }

  if (free) {
    return (
      <div className="flex flex-wrap items-baseline gap-1">
        <span
          className="m-tabular text-4xl font-bold tracking-tight"
          style={{ color: "var(--m-ink)" }}
        >
          {formatNumericRupee(plan.PriceLabel)}
        </span>
        <span
          className="text-sm font-medium"
          style={{ color: "var(--m-muted)" }}
        >
          /month
        </span>
      </div>
    );
  }

  if (billingView === "Monthly") {
    return (
      <div className="flex flex-wrap items-baseline gap-1">
        <span
          className="m-tabular text-4xl font-bold tracking-tight"
          style={{ color: "var(--m-ink)" }}
        >
          {formatNumericRupee(plan.PriceLabel)}
        </span>
        <span
          className="text-sm font-medium"
          style={{ color: "var(--m-muted)" }}
        >
          /month
        </span>
      </div>
    );
  }

  const { yearlyAmount, crossedAmount, savings } = getYearlyPricing(
    plan.PriceLabel,
    plan.YearlyPrice,
    plan.OriginalPrice
  );

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline gap-2">
        <span
          className="m-tabular text-4xl font-bold tracking-tight"
          style={{ color: "var(--m-ink)" }}
        >
          ₹{yearlyAmount.toLocaleString("en-IN")}
        </span>
        <span
          className="text-sm font-medium"
          style={{ color: "var(--m-muted)" }}
        >
          /year
        </span>
      </div>
      {(crossedAmount > 0 && crossedAmount !== yearlyAmount) || savings > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {crossedAmount > 0 && crossedAmount !== yearlyAmount && (
            <span
              className="m-tabular text-xs font-medium line-through"
              style={{ color: "var(--m-muted)" }}
            >
              ₹{crossedAmount.toLocaleString("en-IN")}
            </span>
          )}
          {savings > 0 && (
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: "color-mix(in oklch, #16a34a 12%, transparent)",
                color: "#15803d",
              }}
            >
              Save ₹{savings.toLocaleString("en-IN")}
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function PricingComparison({ plans }: PricingComparisonProps) {
  const [billingView, setBillingView] = useState<"Monthly" | "Yearly">(
    "Monthly"
  );
  const [showMatrix, setShowMatrix] = useState(false);

  const planCards = useMemo(() => {
    return plans.map((plan, index) => {
      const prevPlan = index > 0 ? plans[index - 1] : null;
      const heading = prevPlan
        ? `EVERYTHING IN ${prevPlan.Name.toUpperCase()}, PLUS`
        : "WHAT'S INCLUDED";

      let bullets: string[] = [];

      if (!prevPlan) {
        bullets = ALL_FEATURE_ITEMS.filter((f) => Boolean(plan[f.dbKey])).map(
          (f) => f.label
        );
      } else {
        // Features newly added compared to the previous plan
        const addedFeatures = ALL_FEATURE_ITEMS.filter(
          (f) => Boolean(plan[f.dbKey]) && !Boolean(prevPlan[f.dbKey])
        ).map((f) => f.label);

        // Capacity upgrades compared to the previous plan
        const limitUpgrades: string[] = [];
        if (isLimitHigher(plan.MaxInstitutes, prevPlan.MaxInstitutes)) {
          limitUpgrades.push(
            formatCapacityBullet(plan.MaxInstitutes, "Institute", "Institutes")
          );
        }
        if (isLimitHigher(plan.MaxDepartments, prevPlan.MaxDepartments)) {
          limitUpgrades.push(
            formatCapacityBullet(plan.MaxDepartments, "Department", "Departments")
          );
        }
        if (isLimitHigher(plan.MaxStudents, prevPlan.MaxStudents)) {
          limitUpgrades.push(
            formatCapacityBullet(plan.MaxStudents, "Student", "Students")
          );
        }
        if (isLimitHigher(plan.MaxMentors, prevPlan.MaxMentors)) {
          limitUpgrades.push(
            formatCapacityBullet(plan.MaxMentors, "Mentor", "Mentors")
          );
        }

        bullets = [...addedFeatures, ...limitUpgrades];

        // If nothing changed vs previous plan, show all enabled features so card is never blank
        if (bullets.length === 0) {
          bullets = ALL_FEATURE_ITEMS.filter((f) => Boolean(plan[f.dbKey])).map(
            (f) => f.label
          );
        }
      }

      return {
        plan,
        index,
        kicker: getPlanKicker(plan, index, plans.length),
        heading,
        bullets,
      };
    });
  }, [plans]);

  if (!plans || plans.length === 0) {
    return null;
  }

  const gridColsClass =
    plans.length === 1
      ? "max-w-md mx-auto grid-cols-1"
      : plans.length === 2
        ? "max-w-3xl mx-auto grid-cols-1 md:grid-cols-2"
        : plans.length === 3
          ? "grid-cols-1 md:grid-cols-3"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  const hasAnyTrialFeatures = plans.some(
    (p) => p.TrialFeatures && p.TrialFeatures.trim().length > 0
  );

  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="mx-auto max-w-[1320px] px-5 py-16 sm:px-8 sm:py-24 lg:py-28"
    >
      {/* Header + Billing Toggle */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p
            className="text-xs font-semibold uppercase tracking-[0.14em]"
            style={{ color: "var(--m-muted)" }}
          >
            Plans &amp; Institutional Licensing
          </p>
          <h2
            id="pricing-heading"
            className="mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.025em] sm:text-4xl"
            style={{ color: "var(--m-ink)" }}
          >
            Transparent plans built for campuses of every size
          </h2>
          <p
            className="mt-4 text-base leading-relaxed sm:text-[17px]"
            style={{ color: "var(--m-ink-2)" }}
          >
            Start small with a free pilot and upgrade seamlessly as your
            departments, mentors, and students grow.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Billing period filter"
          className="flex flex-wrap gap-2 self-start lg:self-auto"
        >
          {BILLING_TABS.map((tab) => {
            const selected = tab.id === billingView;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setBillingView(tab.id)}
                className="cursor-pointer whitespace-nowrap rounded-[6px] border px-4 py-2 text-sm font-medium transition-colors"
                style={
                  selected
                    ? {
                        backgroundColor: "var(--m-accent)",
                        borderColor: "var(--m-accent)",
                        color: "var(--m-accent-ink)",
                      }
                    : {
                        backgroundColor: "var(--m-sheet)",
                        borderColor: "var(--m-rule-strong)",
                        color: "var(--m-ink-2)",
                      }
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pricing Cards Grid */}
      <div className={`mt-14 grid items-stretch gap-6 ${gridColsClass}`}>
        {planCards.map(({ plan, kicker, heading, bullets }) => {
          const popular = Boolean(plan.IsPopular);
          const free = isFreePlan(plan);

          return (
            <article
              key={plan.PlanSID}
              className={`relative flex flex-col rounded-2xl border p-6 sm:p-7 transition-shadow ${
                popular ? "lg:-mt-4 lg:pt-9 lg:pb-9 shadow-lg" : "hover:shadow-md"
              }`}
              style={{
                borderColor: popular
                  ? "var(--m-accent-active)"
                  : "var(--m-rule)",
                borderWidth: popular ? "1.5px" : "1px",
                backgroundColor: popular
                  ? "color-mix(in oklch, var(--m-accent-soft) 38%, var(--m-sheet))"
                  : "var(--m-sheet)",
              }}
            >
              {/* Floating Top-Left Pill Badge (matches reference) */}
              {(popular || free) && (
                <div className="absolute -top-3 left-6">
                  {popular ? (
                    <span
                      className="inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em]"
                      style={{
                        backgroundColor: "var(--m-accent-soft)",
                        borderColor: "var(--m-accent-active)",
                        color: "var(--m-ink)",
                      }}
                    >
                      Most Popular
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em]"
                      style={{
                        backgroundColor: "#dcfce7",
                        borderColor: "#16a34a",
                        color: "#15803d",
                      }}
                    >
                      Free
                    </span>
                  )}
                </div>
              )}

              {/* Plan Kicker, Title & Description */}
              <div className="min-h-[118px]">
                <p
                  className="text-[11px] font-bold uppercase tracking-[0.12em]"
                  style={{ color: "var(--m-muted)" }}
                >
                  {kicker}
                </p>
                <h3
                  className="mt-1.5 text-2xl font-bold tracking-tight"
                  style={{ color: "var(--m-ink)" }}
                >
                  {plan.Name}
                </h3>
                <p
                  className="mt-2.5 text-sm leading-relaxed"
                  style={{ color: "var(--m-ink-2)" }}
                >
                  {plan.BestFor}
                </p>
              </div>

              {/* Price & Capacity Summary */}
              <div className="mt-6 min-h-[108px]">
                <PlanPriceBlock plan={plan} billingView={billingView} />
                <p
                  className="mt-2 text-sm font-semibold"
                  style={{ color: "var(--m-ink)" }}
                >
                  {getStudentCapacityText(plan)}
                </p>
                <p
                  className="mt-1 text-xs leading-relaxed"
                  style={{ color: "var(--m-muted)" }}
                >
                  {getSecondaryCapacityNote(plan, billingView)}
                </p>
              </div>

              {/* Full-Width CTA */}
              <div className="mt-6">
                <PlanCtaButton plan={plan} />
              </div>

              {/* Divider + Feature Checklist */}
              <div
                className="mt-7 border-t pt-6 flex-1"
                style={{ borderColor: "var(--m-rule)" }}
              >
                <p
                  className="text-xs font-bold uppercase tracking-[0.08em]"
                  style={{ color: "var(--m-ink)" }}
                >
                  {heading}
                </p>

                <ul className="mt-4 space-y-3">
                  {bullets.map((item, idx) => (
                    <li
                      key={`${plan.PlanSID}-${idx}-${item}`}
                      className="flex items-start gap-2.5 text-sm leading-snug"
                      style={{ color: "var(--m-ink-2)" }}
                    >
                      <span className="mt-0.5">
                        <GreenCheck />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                {plan.TrialFeatures?.trim() && (
                  <p
                    className="mt-5 rounded-lg border px-3 py-2 text-xs leading-relaxed"
                    style={{
                      borderColor: "var(--m-rule)",
                      backgroundColor: "var(--m-paper)",
                      color: "var(--m-ink-2)",
                    }}
                  >
                    <strong style={{ color: "var(--m-ink)" }}>
                      Try-Out Access:
                    </strong>{" "}
                    {plan.TrialFeatures}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Optional Expandable Full Side-by-Side Comparison Matrix */}
      {plans.length > 1 && (
        <div className="mt-10 hidden md:block">
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setShowMatrix((prev) => !prev)}
              aria-expanded={showMatrix}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
              style={{
                backgroundColor: "var(--m-sheet)",
                borderColor: "var(--m-rule-strong)",
                color: "var(--m-ink)",
              }}
            >
              <span>
                {showMatrix
                  ? "Hide full feature comparison"
                  : "Compare all features side by side"}
              </span>
              {showMatrix ? (
                <ChevronUp className="size-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {showMatrix && (
            <div
              className="mt-6 overflow-x-auto rounded-2xl border"
              style={{
                backgroundColor: "var(--m-sheet)",
                borderColor: "var(--m-rule)",
              }}
            >
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 z-10 w-[240px] border-b border-r p-5 text-xs font-semibold uppercase tracking-[0.12em]"
                      style={{
                        borderColor: "var(--m-rule)",
                        backgroundColor: "var(--m-paper)",
                        color: "var(--m-muted)",
                      }}
                    >
                      Feature
                    </th>
                    {plans.map((plan) => (
                      <th
                        key={`matrix-head-${plan.PlanSID}`}
                        scope="col"
                        className="border-b border-r last:border-r-0 p-5 text-center text-sm font-bold"
                        style={{
                          borderColor: "var(--m-rule)",
                          color: "var(--m-ink)",
                          backgroundColor: plan.IsPopular
                            ? "color-mix(in oklch, var(--m-accent-soft) 38%, var(--m-sheet))"
                            : "var(--m-sheet)",
                        }}
                      >
                        {plan.Name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {LIMIT_ROWS.map((row) => (
                    <tr
                      key={`matrix-${row.label}`}
                      className="border-b"
                      style={{ borderColor: "var(--m-rule)" }}
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-r px-5 py-3.5 text-sm font-medium"
                        style={{
                          borderColor: "var(--m-rule)",
                          color: "var(--m-ink)",
                          backgroundColor: "var(--m-paper)",
                        }}
                      >
                        {row.label}
                      </th>
                      {plans.map((plan) => (
                        <td
                          key={`matrix-${plan.PlanSID}-${row.label}`}
                          className="m-tabular border-r last:border-r-0 px-5 py-3.5 text-center text-sm font-semibold"
                          style={{
                            borderColor: "var(--m-rule)",
                            color: "var(--m-ink)",
                          }}
                        >
                          {row.render(plan)}
                        </td>
                      ))}
                    </tr>
                  ))}

                  <tr
                    className="border-b"
                    style={{
                      borderColor: "var(--m-rule)",
                      backgroundColor: "var(--m-desk)",
                    }}
                  >
                    <td
                      colSpan={plans.length + 1}
                      className="px-5 py-2 text-xs font-bold uppercase tracking-[0.12em]"
                      style={{ color: "var(--m-ink-2)" }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="size-3.5" aria-hidden="true" />
                        AI Mentoring Capabilities
                      </span>
                    </td>
                  </tr>
                  {AI_FEATURE_OPTIONS.map((feat) => (
                    <tr
                      key={`matrix-ai-${feat.dbKey}`}
                      className="border-b"
                      style={{ borderColor: "var(--m-rule)" }}
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-r px-5 py-3.5 text-sm font-medium"
                        style={{
                          borderColor: "var(--m-rule)",
                          color: "var(--m-ink)",
                          backgroundColor: "var(--m-paper)",
                        }}
                      >
                        {feat.label}
                      </th>
                      {plans.map((plan) => (
                        <td
                          key={`matrix-${plan.PlanSID}-${feat.dbKey}`}
                          className="border-r last:border-r-0 px-5 py-3.5 text-center"
                          style={{ borderColor: "var(--m-rule)" }}
                        >
                          <StatusMark enabled={Boolean(plan[feat.dbKey])} />
                        </td>
                      ))}
                    </tr>
                  ))}

                  <tr
                    className="border-b"
                    style={{
                      borderColor: "var(--m-rule)",
                      backgroundColor: "var(--m-desk)",
                    }}
                  >
                    <td
                      colSpan={plans.length + 1}
                      className="px-5 py-2 text-xs font-bold uppercase tracking-[0.12em]"
                      style={{ color: "var(--m-ink-2)" }}
                    >
                      Core Platform Features
                    </td>
                  </tr>
                  {MENTORA_FEATURE_OPTIONS.map((feat) => (
                    <tr
                      key={`matrix-core-${feat.dbKey}`}
                      className="border-b last:border-b-0"
                      style={{ borderColor: "var(--m-rule)" }}
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-r px-5 py-3.5 text-sm font-medium"
                        style={{
                          borderColor: "var(--m-rule)",
                          color: "var(--m-ink)",
                          backgroundColor: "var(--m-paper)",
                        }}
                      >
                        {feat.label}
                      </th>
                      {plans.map((plan) => (
                        <td
                          key={`matrix-${plan.PlanSID}-${feat.dbKey}`}
                          className="border-r last:border-r-0 px-5 py-3.5 text-center"
                          style={{ borderColor: "var(--m-rule)" }}
                        >
                          <StatusMark enabled={Boolean(plan[feat.dbKey])} />
                        </td>
                      ))}
                    </tr>
                  ))}

                  {hasAnyTrialFeatures && (
                    <tr
                      className="border-t"
                      style={{ borderColor: "var(--m-rule)" }}
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-r px-5 py-3.5 text-sm font-medium"
                        style={{
                          borderColor: "var(--m-rule)",
                          color: "var(--m-ink)",
                          backgroundColor: "var(--m-paper)",
                        }}
                      >
                        Try-Out Access
                      </th>
                      {plans.map((plan) => (
                        <td
                          key={`matrix-${plan.PlanSID}-trial`}
                          className="border-r last:border-r-0 px-5 py-3.5 text-center text-xs font-medium"
                          style={{
                            borderColor: "var(--m-rule)",
                            color: "var(--m-ink-2)",
                          }}
                        >
                          {plan.TrialFeatures?.trim() ? plan.TrialFeatures : "—"}
                        </td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
