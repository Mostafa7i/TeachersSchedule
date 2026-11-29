"use client";

import Link from "next/link";
import {
  CalendarRange,
  ClipboardCheck,
  UserPlus,
  BookMarked,
  ShieldCheck,
  Settings,
  MessageSquare,
  TableProperties,
  CheckCircle2,
  CircleDashed,
  ArrowUpLeft,
  Clock,
} from "lucide-react";
import { PERMISSIONS } from "@/constants";
import { Skeleton } from "@/components/ui";

const QUICK_ACTIONS = [
  {
    href: "/dashboard/admin/schedules",
    label: "الجدول الأسبوعي",
    desc: "إدارة الحصص والأسابيع",
    icon: CalendarRange,
    color: "text-blue-600 bg-blue-50 border-blue-100 group-hover:bg-blue-600 group-hover:text-white",
    permission: PERMISSIONS.SCHEDULES_VIEW,
  },
  {
    href: "/dashboard/admin/teacher-timetables",
    label: "جداول المعلمين",
    desc: "بناء وتخصيص الجداول",
    icon: TableProperties,
    color: "text-indigo-600 bg-indigo-50 border-indigo-100 group-hover:bg-indigo-600 group-hover:text-white",
    permission: PERMISSIONS.SCHEDULES_VIEW,
  },
  {
    href: "/dashboard/admin/plan-completion",
    label: "الإنجاز والتنبيهات",
    desc: "رصد المتأخرين وتنبيههم",
    icon: ClipboardCheck,
    color: "text-emerald-600 bg-emerald-50 border-emerald-100 group-hover:bg-emerald-600 group-hover:text-white",
    permission: PERMISSIONS.SCHEDULES_VIEW,
  },
  {
    href: "/dashboard/admin/users",
    label: "المعلمون والمستخدمون",
    desc: "إضافة وتعديل الحسابات",
    icon: UserPlus,
    color: "text-cyan-600 bg-cyan-50 border-cyan-100 group-hover:bg-cyan-600 group-hover:text-white",
    permission: PERMISSIONS.USERS_VIEW,
  },
  {
    href: "/dashboard/admin/subjects",
    label: "المواد الدراسية",
    desc: "تخصيص الألوان والمقررات",
    icon: BookMarked,
    color: "text-amber-600 bg-amber-50 border-amber-100 group-hover:bg-amber-600 group-hover:text-white",
    permission: PERMISSIONS.SUBJECTS_VIEW,
  },
  {
    href: "/dashboard/admin/feedback",
    label: "الشكاوى والمقترحات",
    desc: "مراجعة رسائل المعلمين",
    icon: MessageSquare,
    color: "text-rose-600 bg-rose-50 border-rose-100 group-hover:bg-rose-600 group-hover:text-white",
    hasFeedbackBadge: true,
  },
  {
    href: "/dashboard/admin/roles",
    label: "الأدوار والصلاحيات",
    desc: "ضبط صلاحيات الوصول",
    icon: ShieldCheck,
    color: "text-purple-600 bg-purple-50 border-purple-100 group-hover:bg-purple-600 group-hover:text-white",
    permission: PERMISSIONS.ROLES_VIEW,
  },
  {
    href: "/dashboard/admin/settings",
    label: "إعدادات المدرسة",
    desc: "الشعار وأيام العمل",
    icon: Settings,
    color: "text-slate-600 bg-slate-100 border-slate-200 group-hover:bg-slate-800 group-hover:text-white",
    permission: PERMISSIONS.SETTINGS_VIEW,
  },
];

const FEEDBACK_STATUS_LABEL = {
  PENDING: { label: "جديد", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  IN_REVIEW: { label: "قيد المراجعة", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  REPLIED: { label: "تم الرد", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  RESOLVED: { label: "محلول", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CLOSED: { label: "مغلق", cls: "bg-slate-100 text-slate-600 border-slate-200" },
};

export default function QuickActionsAndHealth({
  loading,
  isAdmin,
  hasPermission,
  pendingFeedbackCount = 0,
  recentFeedback = [],
  readinessChecks = [],
}) {
  const allowedActions = QUICK_ACTIONS.filter(
    (action) => !action.permission || isAdmin() || hasPermission(action.permission),
  );

  const passedChecks = readinessChecks.filter((c) => c.done).length;

  return (
    <div className="space-y-4">
      {/* Quick Launchpad */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-black text-slate-900">
              مركز الوصول السريع
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              اختصارات مباشرة لأقسام الإدارة الأساسية
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {allowedActions.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group relative p-3.5 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:border-slate-200 hover:shadow-sm transition-all flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${item.color}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  {item.hasFeedbackBadge && pendingFeedbackCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
                      {pendingFeedbackCount}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 group-hover:text-blue-700 transition-colors">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                    {item.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Feedback Inbox Preview + System Readiness */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Recent Feedback */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-rose-600" />
              أحدث الشكاوى والمقترحات
            </h3>
            <Link
              href="/dashboard/admin/feedback"
              className="text-xs font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-0.5"
            >
              الكل
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : recentFeedback.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-6 text-center text-xs text-slate-400">
              <MessageSquare className="w-7 h-7 mb-1.5 opacity-30" />
              لا توجد رسائل واردة حالياً
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentFeedback.slice(0, 3).map((fb) => {
                const st =
                  FEEDBACK_STATUS_LABEL[fb.status] ||
                  FEEDBACK_STATUS_LABEL.PENDING;
                const sender = fb.isAnonymous
                  ? "مجهول"
                  : fb.teacher?.name || fb.user?.name || "معلم";
                return (
                  <Link
                    key={fb._id}
                    href="/dashboard/admin/feedback"
                    className="block p-3 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-slate-800 truncate">
                        {fb.subject || fb.title || "رسالة بدون عنوان"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${st.cls}`}
                      >
                        {st.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">من: {sender}</span>
                      <span className="inline-flex items-center gap-1 shrink-0 font-mono text-[10px]">
                        <Clock className="w-3 h-3" />
                        {new Date(fb.createdAt).toLocaleDateString("ar-SA")}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* System Readiness Checklist */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-black text-slate-900">
              جاهزية إعدادات النظام
            </h3>
            {!loading && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                {passedChecks}/{readinessChecks.length} مكتمل
              </span>
            )}
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-9 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {readinessChecks.map((check) => (
                <Link
                  key={check.id}
                  href={check.href}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/70 hover:bg-slate-100/70 border border-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {check.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <CircleDashed className="w-4 h-4 text-amber-500 shrink-0" />
                    )}
                    <span
                      className={`text-xs font-semibold truncate ${
                        check.done ? "text-slate-700" : "text-amber-800"
                      }`}
                    >
                      {check.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 shrink-0">
                    {check.done ? "جاهز" : "إعداد ←"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
