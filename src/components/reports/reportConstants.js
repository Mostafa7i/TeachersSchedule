export const REPORT_CATEGORIES = {
  WEEKLY_REPORT: { label: "تقرير أسبوعي", color: "bg-blue-50 text-blue-700 border-blue-200" },
  STUDENT_GRADES: { label: "درجات وتقييمات", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  ATTENDANCE: { label: "حضور وغياب", color: "bg-amber-50 text-amber-800 border-amber-200" },
  ACTIVITY: { label: "نشاط أو فعالية", color: "bg-purple-50 text-purple-700 border-purple-200" },
  GENERAL: { label: "تقرير عام", color: "bg-slate-100 text-slate-700 border-slate-200" },
  OTHER: { label: "أخرى", color: "bg-slate-100 text-slate-700 border-slate-200" },
};

export const REPORT_STATUS_META = {
  PENDING: {
    label: "بانتظار المراجعة",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  REVIEWED: {
    label: "تم الاطلاع",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-500",
  },
  APPROVED: {
    label: "معتمد",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  NEEDS_REVISION: {
    label: "يحتاج تعديل",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
};

export function formatFileSize(bytes = 0) {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
