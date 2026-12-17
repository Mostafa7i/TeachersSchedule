"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Eye,
  Bell,
  ArrowUpLeft,
  Megaphone,
  GraduationCap,
  CalendarDays,
} from "lucide-react";
import { Skeleton } from "@/components/ui";
import { withSectionPath } from "@/lib/sections";

const STATUS_META = {
  COMPLETED: {
    label: "مكتمل",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    barClass: "bg-emerald-500",
    icon: CheckCircle2,
  },
  PARTIAL: {
    label: "جاري العمل",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    barClass: "bg-amber-500",
    icon: AlertTriangle,
  },
  NOT_STARTED: {
    label: "لم يبدأ",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    barClass: "bg-rose-500",
    icon: XCircle,
  },
  NO_CLASSES: {
    label: "بدون حصص",
    badgeClass: "bg-slate-50 text-slate-500 border-slate-200",
    barClass: "bg-slate-300",
    icon: GraduationCap,
  },
};

export default function CompletionCommandPanel({
  loading,
  teachers = [],
  summary = {},
  onPreviewTeacher,
  onSendSingleReminder,
  onOpenBulkReminder,
}) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Exclude vacant timetable placeholders from teacher accountability list
  const realTeachers = useMemo(
    () =>
      teachers.filter((item) => {
        const email = item.teacher?.email || "";
        return !email.startsWith("slot_") && item.totalAssigned > 0;
      }),
    [teachers],
  );

  const counts = useMemo(() => {
    let completed = 0;
    let partial = 0;
    let notStarted = 0;
    realTeachers.forEach((t) => {
      if (t.status === "COMPLETED") completed += 1;
      else if (t.status === "PARTIAL") partial += 1;
      else if (t.status === "NOT_STARTED") notStarted += 1;
    });
    return {
      total: realTeachers.length,
      completed,
      partial,
      notStarted,
      incomplete: partial + notStarted,
    };
  }, [realTeachers]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return realTeachers
      .filter((item) => {
        if (filter === "incomplete" && item.status === "COMPLETED") return false;
        if (filter === "completed" && item.status !== "COMPLETED") return false;
        if (q) {
          const nameMatch = item.teacher?.name?.toLowerCase().includes(q);
          const subjectMatch = item.teacher?.subjects?.some((s) =>
            s.name?.toLowerCase().includes(q),
          );
          return nameMatch || subjectMatch;
        }
        return true;
      })
      .sort((a, b) => {
        // Put incomplete teachers requiring attention at the top unless filtering completed
        if (filter !== "completed") {
          const aDone = a.status === "COMPLETED" ? 1 : 0;
          const bDone = b.status === "COMPLETED" ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
        }
        return (a.completionRate ?? 0) - (b.completionRate ?? 0);
      });
  }, [realTeachers, filter, search]);

  const visibleTeachers = filteredList.slice(0, 7);

  const completedPct = counts.total
    ? Math.round((counts.completed / counts.total) * 100)
    : 0;
  const partialPct = counts.total
    ? Math.round((counts.partial / counts.total) * 100)
    : 0;
  const notStartedPct = Math.max(0, 100 - completedPct - partialPct);

  return (
    <div className="bg-white rounded-2xl border border-slate-900/80 shadow-md flex flex-col overflow-hidden">
      {/* Panel Header */}
      <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-black text-slate-900">
              متابعة إنجاز المعلمين المباشرة
            </h2>
            {!loading && counts.incomplete > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                {counts.incomplete} بحاجة لمتابعة
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            استعراض سريع لنسب التحضير الأسبوعي وإرسال تنبيهات فورية
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!loading && counts.incomplete > 0 && (
            <button
              type="button"
              onClick={onOpenBulkReminder}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>تنبيه المتأخرين ({counts.incomplete})</span>
            </button>
          )}
          <Link
            href={withSectionPath("/dashboard/admin/plan-completion")}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
          >
            <span>التقرير الكامل</span>
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Segmented Distribution Bar */}
      {!loading && counts.total > 0 && (
        <div className="px-5 pt-4 pb-3 bg-slate-50/60 border-b-2 border-slate-400 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                مكتمل ({counts.completed})
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-700">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                جاري ({counts.partial})
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-700">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                لم يبدأ ({counts.notStarted})
              </span>
            </div>
            <span className="text-slate-600 font-semibold">
              {summary?.totalMissingLessons ?? 0} درس فارغ
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden flex">
            {completedPct > 0 && (
              <div
                style={{ width: `${completedPct}%` }}
                className="bg-emerald-500 h-full transition-all duration-500"
                title={`مكتمل: ${counts.completed}`}
              />
            )}
            {partialPct > 0 && (
              <div
                style={{ width: `${partialPct}%` }}
                className="bg-amber-400 h-full transition-all duration-500"
                title={`جاري العمل: ${counts.partial}`}
              />
            )}
            {notStartedPct > 0 && counts.notStarted > 0 && (
              <div
                style={{ width: `${notStartedPct}%` }}
                className="bg-rose-500 h-full transition-all duration-500"
                title={`لم يبدأ: ${counts.notStarted}`}
              />
            )}
          </div>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="px-5 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start">
          {[
            { key: "all", label: `الكل (${counts.total})` },
            { key: "incomplete", label: `متأخرون (${counts.incomplete})` },
            { key: "completed", label: `مكتملون (${counts.completed})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter === tab.key
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالمعلم أو المادة..."
            className="w-full pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none transition-colors"
          />
        </div>
      </div>

      {/* Teachers List */}
      <div className="divide-y divide-slate-500 flex-1">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : visibleTeachers.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700">
              {realTeachers.length === 0
                ? "لا توجد حصص مسندة للمعلمين في هذا الأسبوع"
                : "لا توجد نتائج تطابق التصفية الحالية"}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {realTeachers.length === 0
                ? "يمكنك تعيين الجداول من صفحة إدارة الجداول الأسبوعية."
                : "جرّب تغيير حالة التصفية أو مسح نص البحث."}
            </p>
          </div>
        ) : (
          visibleTeachers.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.NO_CLASSES;
            const StatusIcon = meta.icon;
            const isIncomplete =
              item.status === "PARTIAL" || item.status === "NOT_STARTED";
            const rate = Math.min(100, Math.max(0, item.completionRate || 0));

            return (
              <div
                key={item.teacher._id}
                className="px-5 py-3.5 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                {/* Teacher Identity & Subjects */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-linear-to-br from-slate-800 to-blue-900 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-2xs">
                    {item.teacher?.name?.charAt(0) || "م"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {item.teacher?.name}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}
                      >
                        <StatusIcon className="w-3 h-3" />
                        {meta.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      {item.teacher?.subjects?.slice(0, 2).map((sub) => (
                        <span
                          key={sub._id || sub.name}
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                          style={{ backgroundColor: sub.color || "#3b82f6" }}
                        >
                          {sub.name}
                        </span>
                      ))}
                      <span className="text-[11px] text-slate-400 font-medium">
                        {item.completedCount}/{item.totalAssigned} حصة
                      </span>
                      {item.missingLessonCount > 0 && (
                        <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">
                          {item.missingLessonCount} ناقص
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Progress & Quick Actions */}
                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="w-28 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-black text-slate-700">
                      <span>الإنجاز</span>
                      <span>{rate}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${meta.barClass}`}
                        style={{ width: `${rate}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Link
                      href={withSectionPath(
                        `/dashboard/admin/teacher-timetables?teacherId=${item.teacher._id}`,
                      )}
                      title="استعراض جدول حصص المعلم"
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 text-[11px] font-bold transition-colors"
                    >
                      <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">استعراض الجدول</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => onPreviewTeacher(item.teacher)}
                      title="استعراض وتعديل خطة المعلم"
                      className="p-2 rounded-xl bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {isIncomplete && (
                      <button
                        type="button"
                        onClick={() => onSendSingleReminder(item)}
                        title="إرسال تنبيه سريع للمعلم"
                        className="p-2 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200 hover:border-amber-600 transition-colors cursor-pointer"
                      >
                        <Bell className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Show All */}
      {!loading && filteredList.length > visibleTeachers.length && (
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 text-center">
          <Link
            href={withSectionPath("/dashboard/admin/plan-completion")}
            className="text-xs font-bold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
          >
            عرض باقي المعلمين ({filteredList.length - visibleTeachers.length} آخرين)
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
