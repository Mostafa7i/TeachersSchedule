"use client";

import Link from "next/link";
import { BarChart3, BookOpen, Calendar, ArrowUpLeft } from "lucide-react";
import { Skeleton } from "@/components/ui";

export default function ScheduleAnalyticsPanel({
  loading,
  dayStats = [],
  subjectStats = [],
  activeDaysCount = 0,
  periodsCount = 6,
}) {
  const maxDayTotal = Math.max(1, ...dayStats.map((d) => d.total));

  return (
    <div className="space-y-4">
      {/* 1. Day-by-Day Weekly Distribution Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              توزيع الحصص والتحضير بالأيام
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeDaysCount} أيام مفعّلة • {periodsCount} حصص يومياً
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-bold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
              محضّرة
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-200" />
              مجدولة
            </span>
          </div>
        </div>

        {loading ? (
          <div className="h-44 flex items-end gap-3 pt-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="flex-1 h-full rounded-xl" />
            ))}
          </div>
        ) : dayStats.every((d) => d.total === 0) ? (
          <div className="py-10 text-center text-xs text-slate-400">
            <Calendar className="w-8 h-8 mx-auto mb-2 opacity-40" />
            لا توجد حصص مجدولة لعرض التوزيع اليومي
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {dayStats.map((dayItem) => {
              const totalPct = Math.round((dayItem.total / maxDayTotal) * 100);
              const preparedRatio =
                dayItem.total > 0
                  ? Math.round((dayItem.prepared / dayItem.total) * 100)
                  : 0;

              return (
                <div key={dayItem.day} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 w-20 truncate">
                      {dayItem.day}
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-bold text-blue-700">
                        {dayItem.prepared}
                      </span>
                      <span className="text-slate-400">/</span>
                      <span className="font-semibold text-slate-600">
                        {dayItem.total} حصة
                      </span>
                      <span className="w-9 text-left font-black text-slate-500">
                        {preparedRatio}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-200 rounded-full overflow-hidden transition-all duration-500"
                      style={{ width: `${Math.max(totalPct, dayItem.total > 0 ? 6 : 0)}%` }}
                    >
                      <div
                        className="h-full bg-gradient-to-l from-blue-600 to-indigo-500 rounded-full transition-all duration-700"
                        style={{ width: `${preparedRatio}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Top Subjects Load Breakdown */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-600" />
            أكثر المواد حضوراً هذا الأسبوع
          </h2>
          <Link
            href="/dashboard/admin/subjects"
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-0.5"
          >
            المواد
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        ) : subjectStats.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">
            لا توجد بيانات مواد مسجلة في جدول الأسبوع المحدّد
          </p>
        ) : (
          <div className="space-y-2.5">
            {subjectStats.slice(0, 5).map((sub) => {
              const rate = sub.total
                ? Math.round((sub.prepared / sub.total) * 100)
                : 0;
              return (
                <div
                  key={sub.id}
                  className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-100 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-8 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color || "#3b82f6" }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {sub.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {sub.total} حصة أسبوعياً
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-left">
                      <span
                        className={`text-xs font-black ${
                          rate === 100
                            ? "text-emerald-600"
                            : rate >= 50
                              ? "text-blue-600"
                              : "text-amber-600"
                        }`}
                      >
                        {rate}%
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        تحضير
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
