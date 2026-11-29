"use client";

import Link from "next/link";
import {
  Users,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ArrowUpLeft,
  AlertCircle,
  MessageSquareMore,
  Sparkles,
} from "lucide-react";
import { Skeleton } from "@/components/ui";

/**
 * Circular SVG progress ring for overall weekly plan completion KPI.
 */
function CompletionRing({ percentage = 0 }) {
  const safePct = Math.min(100, Math.max(0, Number(percentage) || 0));
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (safePct / 100) * circumference;

  const strokeColor =
    safePct >= 80
      ? "stroke-emerald-500"
      : safePct >= 45
        ? "stroke-amber-500"
        : "stroke-rose-500";

  return (
    <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
      <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          strokeWidth="5"
          className="stroke-slate-100"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={`${strokeColor} transition-all duration-700 ease-out`}
        />
      </svg>
      <span className="absolute text-xs font-black text-slate-800">
        {safePct}%
      </span>
    </div>
  );
}

export default function DashboardStatsGrid({
  loading,
  stats,
  completionSummary,
  pendingFeedbackCount,
}) {
  const completionPct = completionSummary?.overallCompletionPercentage ?? 0;
  const completedTeachers = completionSummary?.fullyCompletedTeachers ?? 0;
  const incompleteTeachers = completionSummary?.incompleteTeachers ?? 0;

  return (
    <section
      aria-label="المؤشرات الرئيسية"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {/* 1. Plan Completion Card */}
      <Link
        href="/dashboard/admin/plan-completion"
        className="group relative bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-emerald-200 transition-all duration-200 overflow-hidden"
      >
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400 opacity-80" />
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              إنجاز خطط الأسبوع
            </span>
            {loading ? (
              <Skeleton className="h-8 w-20 mt-1" />
            ) : (
              <div className="flex items-baseline gap-2">
                <p className="text-3xl font-black text-slate-900 tracking-tight">
                  {completionPct}%
                </p>
                {completionPct === 100 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                    <Sparkles className="w-3 h-3" />
                    مكتمل
                  </span>
                )}
              </div>
            )}
          </div>
          {loading ? (
            <Skeleton className="w-14 h-14 rounded-full" />
          ) : (
            <CompletionRing percentage={completionPct} />
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          {loading ? (
            <Skeleton className="h-4 w-32" />
          ) : (
            <div className="flex items-center gap-2 font-semibold">
              <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                {completedTeachers} مكتمل
              </span>
              {incompleteTeachers > 0 && (
                <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                  {incompleteTeachers} متأخر
                </span>
              )}
            </div>
          )}
          <span className="text-emerald-600 font-bold inline-flex items-center gap-0.5 group-hover:-translate-x-0.5 transition-transform">
            متابعة
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </span>
        </div>
      </Link>

      {/* 2. Teachers & Vacant Slots Card */}
      <Link
        href="/dashboard/admin/users"
        className="group relative bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-blue-200 transition-all duration-200 overflow-hidden"
      >
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-blue-600 to-indigo-500 opacity-80" />
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <Users className="w-3.5 h-3.5 text-blue-600" />
              الكادر التعليمي النشط
            </span>
            {loading ? (
              <Skeleton className="h-8 w-20 mt-1" />
            ) : (
              <div className="flex items-baseline gap-2">
                <p className="text-3xl font-black text-slate-900 tracking-tight">
                  {stats.teachersCount}
                </p>
                <span className="text-xs font-semibold text-slate-400">
                  معلم
                </span>
              </div>
            )}
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 group-hover:scale-105 transition-transform shrink-0">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          {loading ? (
            <Skeleton className="h-4 w-32" />
          ) : stats.vacantSlotsCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-semibold">
              <AlertCircle className="w-3 h-3" />
              {stats.vacantSlotsCount} جدول شاغر
            </span>
          ) : (
            <span className="text-slate-500 font-medium">
              جميع الجداول معيّنة
            </span>
          )}
          <span className="text-blue-600 font-bold inline-flex items-center gap-0.5 group-hover:-translate-x-0.5 transition-transform">
            المستخدمون
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </span>
        </div>
      </Link>

      {/* 3. Weekly Schedules & Classes Card */}
      <Link
        href="/dashboard/admin/schedules"
        className="group relative bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-violet-200 transition-all duration-200 overflow-hidden"
      >
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-violet-600 to-purple-500 opacity-80" />
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <CalendarDays className="w-3.5 h-3.5 text-violet-600" />
              حصص الأسبوع المحدّد
            </span>
            {loading ? (
              <Skeleton className="h-8 w-20 mt-1" />
            ) : (
              <div className="flex items-baseline gap-2">
                <p className="text-3xl font-black text-slate-900 tracking-tight">
                  {stats.schedulesCount}
                </p>
                <span className="text-xs font-semibold text-slate-400">
                  حصة
                </span>
              </div>
            )}
          </div>
          <div className="w-12 h-12 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center border border-violet-100 group-hover:scale-105 transition-transform shrink-0">
            <CalendarDays className="w-6 h-6" />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          {loading ? (
            <Skeleton className="h-4 w-32" />
          ) : (
            <span className="text-slate-600 font-semibold">
              {stats.classesCount} فصل دراسي • {stats.weeksCount} أسابيع
            </span>
          )}
          <span className="text-violet-600 font-bold inline-flex items-center gap-0.5 group-hover:-translate-x-0.5 transition-transform">
            الجدول
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </span>
        </div>
      </Link>

      {/* 4. Subjects & Feedback Inbox Card */}
      <Link
        href={
          pendingFeedbackCount > 0
            ? "/dashboard/admin/feedback"
            : "/dashboard/admin/subjects"
        }
        className="group relative bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-amber-200 transition-all duration-200 overflow-hidden"
      >
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-amber-500 to-orange-500 opacity-80" />
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <BookOpen className="w-3.5 h-3.5 text-amber-600" />
              المواد والرسائل الواردة
            </span>
            {loading ? (
              <Skeleton className="h-8 w-20 mt-1" />
            ) : (
              <div className="flex items-baseline gap-2">
                <p className="text-3xl font-black text-slate-900 tracking-tight">
                  {stats.subjectsCount}
                </p>
                <span className="text-xs font-semibold text-slate-400">
                  مادة نشطة
                </span>
              </div>
            )}
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100 group-hover:scale-105 transition-transform shrink-0 relative">
            <BookOpen className="w-6 h-6" />
            {!loading && pendingFeedbackCount > 0 && (
              <span className="absolute -top-1 -left-1 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                {pendingFeedbackCount}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          {loading ? (
            <Skeleton className="h-4 w-32" />
          ) : pendingFeedbackCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md font-bold">
              <MessageSquareMore className="w-3.5 h-3.5" />
              {pendingFeedbackCount} رسالة بانتظار الرد
            </span>
          ) : (
            <span className="text-slate-500 font-medium">
              لا توجد رسائل معلّقة
            </span>
          )}
          <span className="text-amber-600 font-bold inline-flex items-center gap-0.5 group-hover:-translate-x-0.5 transition-transform">
            {pendingFeedbackCount > 0 ? "الشكاوى" : "المواد"}
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </span>
        </div>
      </Link>
    </section>
  );
}
