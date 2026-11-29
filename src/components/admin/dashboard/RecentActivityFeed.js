"use client";

import Link from "next/link";
import {
  PlusCircle,
  Pencil,
  Trash2,
  LogIn,
  Copy,
  ToggleLeft,
  KeyRound,
  Activity,
  ArrowUpLeft,
} from "lucide-react";
import { Skeleton } from "@/components/ui";

const ACTION_CONFIG = {
  CREATE: {
    label: "إنشاء",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500 text-white",
    icon: PlusCircle,
  },
  UPDATE: {
    label: "تحديث",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-500 text-white",
    icon: Pencil,
  },
  DELETE: {
    label: "حذف",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-500 text-white",
    icon: Trash2,
  },
  LOGIN: {
    label: "دخول",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
    dot: "bg-purple-500 text-white",
    icon: LogIn,
  },
  COPY: {
    label: "نسخ",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500 text-white",
    icon: Copy,
  },
  TOGGLE_STATUS: {
    label: "تغيير حالة",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dot: "bg-indigo-500 text-white",
    icon: ToggleLeft,
  },
  RESET_PASSWORD: {
    label: "كلمة مرور",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500 text-white",
    icon: KeyRound,
  },
};

function formatRelativeTime(dateInput) {
  if (!dateInput) return "";
  const date = new Date(dateInput);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "الآن";
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `منذ ${diffHours} س`;
  return date.toLocaleDateString("ar-SA", { month: "short", day: "numeric" });
}

export default function RecentActivityFeed({ loading, logs = [], hasAuditAccess }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-600" />
            أحدث حركات النظام
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            سجل العمليات والتعديلات المباشر
          </p>
        </div>

        {hasAuditAccess && (
          <Link
            href="/dashboard/admin/audit-logs"
            className="text-xs font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-0.5"
          >
            السجل الكامل
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : !hasAuditAccess ? (
        <div className="flex-1 flex flex-col items-center justify-center py-10 text-center text-xs text-slate-400">
          <Activity className="w-8 h-8 mb-2 opacity-30" />
          لا تملك صلاحية عرض سجل التدقيق
        </div>
      ) : logs.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-10 text-center text-xs text-slate-400">
          <Activity className="w-8 h-8 mb-2 opacity-30" />
          لا توجد عمليات مسجلة حتى الآن
        </div>
      ) : (
        <div className="relative space-y-3 before:absolute before:right-4 before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
          {logs.slice(0, 7).map((log) => {
            const cfg = ACTION_CONFIG[log.action] || {
              label: log.action,
              badge: "bg-slate-100 text-slate-700 border-slate-200",
              dot: "bg-slate-600 text-white",
              icon: Activity,
            };
            const Icon = cfg.icon;

            return (
              <div key={log._id} className="relative flex items-start gap-3 pr-1">
                <div
                  className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-1 ring-4 ring-white ${cfg.dot}`}
                >
                  <Icon className="w-3 h-3" />
                </div>

                <div className="flex-1 min-w-0 bg-slate-50/70 hover:bg-slate-50 border border-slate-100 rounded-xl p-2.5 transition-colors">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${cfg.badge}`}
                    >
                      {cfg.label}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-800 line-clamp-2 leading-relaxed">
                    {log.description}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 truncate">
                    {log.userName} ({log.userRole || "مستخدم"})
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
