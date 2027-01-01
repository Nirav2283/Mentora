"use client";

import React from "react";
import { FileCheck2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";

export interface NaacDepartmentRow {
  departmentSid: string;
  departmentName: string;
  departmentCode: string | null;
  totalStudents: number;
  totalMentors: number;
  totalSessions: number;
  parentMeetings: number;
  highStressCases: number;
  attendanceRate: number;
}

export interface PrintNaacReportProps {
  collegeName: string;
  collegeLogoUrl?: string | null;
  academicYear: string;
  attendanceThresholdPct: number;
  overall: {
    totalStudents: number;
    totalMentors: number;
    totalSessions: number;
    attendanceRate: number;
    parentMeetings: number;
    highStressCases: number;
    highStressFollowedUp: number;
    belowThresholdStudents: number;
  };
  departments: NaacDepartmentRow[];
  isActivePrint: boolean;
  onPrint: () => void;
}

function formatRatio(students: number, mentors: number): string {
  if (mentors <= 0) return students > 0 ? `${students} : 0` : "—";
  return `1 : ${(students / mentors).toFixed(1)}`;
}

export function PrintNaacReport({
  collegeName,
  collegeLogoUrl,
  academicYear,
  attendanceThresholdPct,
  overall,
  departments,
  isActivePrint,
  onPrint,
}: PrintNaacReportProps) {
  return (
    <>
      <div className="print:hidden">
        <Button type="button" onClick={onPrint} className="gap-2">
          <FileCheck2 className="size-4" />
          NAAC Report Pack
        </Button>
      </div>

      {isActivePrint && (
        <div className="hidden print:block text-black bg-white font-sans text-[11.5px] leading-snug">
          {/* Institutional Header */}
          <div className="flex items-start justify-between border-b-2 border-black pb-3 mb-5">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-neutral-600 font-semibold">
                NAAC / IQAC Accreditation Evidence Pack · Criterion 2.3.3
              </p>
              <h1 className="text-xl font-bold tracking-tight mt-0.5">
                {collegeName}
              </h1>
              <p className="text-xs text-neutral-700 mt-0.5">
                Ratio of Students to Mentor &amp; Institutional Mentoring Outcome Summary · AY{" "}
                {academicYear}
              </p>
            </div>
            <div className="text-right">
              {collegeLogoUrl ? (
                <img
                  src={collegeLogoUrl}
                  alt={collegeName}
                  className="h-12 max-w-[180px] w-auto object-contain object-right ml-auto mb-1"
                />
              ) : (
                <img
                  src="/Mentora.png"
                  alt="Mentora"
                  className="h-7 w-auto object-contain ml-auto mb-1"
                />
              )}
              <p className="text-[10px] text-neutral-600" suppressHydrationWarning>
                Generated:{" "}
                {new Date().toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Kolkata",
                })}
              </p>
            </div>
          </div>

          {/* Section 1: Institutional KPIs */}
          <h2 className="text-xs font-bold uppercase tracking-wider mb-2">
            1. Institutional Mentoring Overview
          </h2>
          <table className="w-full border-collapse border border-neutral-400 mb-5 text-[11px]">
            <tbody>
              <tr>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Active Students (Mentees)
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {overall.totalStudents}
                </td>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Full-Time Mentors
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {overall.totalMentors}
                </td>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Mentor : Mentee Ratio
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {formatRatio(overall.totalStudents, overall.totalMentors)}
                </td>
              </tr>
              <tr>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Sessions Conducted
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {overall.totalSessions}
                </td>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Mentoring Attendance %
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {overall.attendanceRate.toFixed(1)}%
                </td>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Parent-Attended Meetings
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {overall.parentMeetings}
                </td>
              </tr>
              <tr>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  High-Stress Cases Identified
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {overall.highStressCases}
                </td>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Follow-Ups Scheduled / Completed
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {overall.highStressFollowedUp} / {overall.highStressCases}
                </td>
                <td className="border border-neutral-400 px-3 py-2 bg-neutral-100 font-semibold">
                  Below {attendanceThresholdPct}% Attendance
                </td>
                <td className="border border-neutral-400 px-3 py-2 font-bold">
                  {overall.belowThresholdStudents}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Section 2: Department Ratio & Outcomes */}
          <h2 className="text-xs font-bold uppercase tracking-wider mb-2">
            2. Department-Wise Mentor-to-Mentee Ratio &amp; Engagement
          </h2>
          <table className="w-full border-collapse border border-neutral-400 text-[10.5px]">
            <thead>
              <tr className="bg-neutral-100">
                <th className="border border-neutral-400 px-2 py-2 text-left">
                  Department
                </th>
                <th className="border border-neutral-400 px-2 py-2 text-left w-16">
                  Code
                </th>
                <th className="border border-neutral-400 px-2 py-2 text-right w-18">
                  Mentees
                </th>
                <th className="border border-neutral-400 px-2 py-2 text-right w-18">
                  Mentors
                </th>
                <th className="border border-neutral-400 px-2 py-2 text-right w-20">
                  Ratio
                </th>
                <th className="border border-neutral-400 px-2 py-2 text-right w-18">
                  Sessions
                </th>
                <th className="border border-neutral-400 px-2 py-2 text-right w-20">
                  Parent Mtgs
                </th>
                <th className="border border-neutral-400 px-2 py-2 text-right w-20">
                  High Stress
                </th>
                <th className="border border-neutral-400 px-2 py-2 text-right w-20">
                  Attendance
                </th>
              </tr>
            </thead>
            <tbody>
              {departments.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="border border-neutral-400 px-3 py-4 text-center text-neutral-600"
                  >
                    No department data available.
                  </td>
                </tr>
              ) : (
                departments.map((d) => (
                  <tr key={d.departmentSid} className="break-inside-avoid">
                    <td className="border border-neutral-400 px-2 py-1.5 font-semibold">
                      {d.departmentName}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1.5 font-mono">
                      {d.departmentCode || "—"}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1.5 text-right">
                      {d.totalStudents}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1.5 text-right">
                      {d.totalMentors}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1.5 text-right font-semibold">
                      {formatRatio(d.totalStudents, d.totalMentors)}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1.5 text-right">
                      {d.totalSessions}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1.5 text-right">
                      {d.parentMeetings}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1.5 text-right">
                      {d.highStressCases}
                    </td>
                    <td className="border border-neutral-400 px-2 py-1.5 text-right">
                      {d.totalSessions > 0
                        ? `${d.attendanceRate.toFixed(1)}%`
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Declaration / Verification Note */}
          <p className="mt-5 text-[10px] text-neutral-700 border border-neutral-300 bg-neutral-50 px-3 py-2 break-inside-avoid">
            <strong>Declaration:</strong> This institutional mentoring summary
            is generated directly from verified session records, attendance
            logs, parent interactions, and mentor-mentee mappings maintained by{" "}
            {collegeName}. Individual confidential staff remarks are excluded
            from this accreditation pack.
          </p>

          {/* Signature Block */}
          <div className="grid grid-cols-3 gap-10 mt-14 pt-4 break-inside-avoid text-[11px]">
            <div className="text-center">
              <div className="border-t border-black pt-1.5 font-semibold">
                Mentoring Coordinator
              </div>
              <p className="text-[10px] text-neutral-600 mt-0.5">
                Signature &amp; Date
              </p>
            </div>
            <div className="text-center">
              <div className="border-t border-black pt-1.5 font-semibold">
                IQAC Director / Convener
              </div>
              <p className="text-[10px] text-neutral-600 mt-0.5">
                Signature &amp; Date
              </p>
            </div>
            <div className="text-center">
              <div className="border-t border-black pt-1.5 font-semibold">
                Principal / Head of Institution
              </div>
              <p className="text-[10px] text-neutral-600 mt-0.5">
                Seal &amp; Signature
              </p>
            </div>
          </div>

          {collegeLogoUrl && (
            <div className="mt-8 pt-2 border-t border-neutral-300 flex items-center justify-end gap-1.5 text-[9px] text-neutral-500">
              <span>Powered by</span>
              <img
                src="/Mentora.png"
                alt="Mentora"
                className="h-3.5 w-auto object-contain opacity-80"
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}
