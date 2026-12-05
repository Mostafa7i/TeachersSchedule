"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import {
  Upload,
  FileText,
  CheckCircle2,
  UserCheck,
  ClipboardList,
  SkipForward,
  Search,
  Eye,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { Modal } from "@/components/ui";
import { useToast } from "@/contexts/ToastContext";
import { schedulesService, weeksService } from "@/services/schedules.service";
import { usersService } from "@/services/users.service";

const DAYS_ORDER = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس"];

export default function PdfTimetableImportModal({
  isOpen,
  onClose,
  weeks = [],
  currentWeek,
  teachers = [],
  onImportSuccess,
}) {
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [fetchedWeeks, setFetchedWeeks] = useState([]);
  const [selectedWeekId, setSelectedWeekId] = useState("");

  const [parsedTimetables, setParsedTimetables] = useState([]);
  const [availableTeachers, setAvailableTeachers] = useState([]);
  const [step, setStep] = useState("upload"); // "upload" | "review"
  const [previewTimetable, setPreviewTimetable] = useState(null);
  const [filterAction, setFilterAction] = useState("all"); // "all" | "assign" | "vacant" | "skip"
  const [searchQuery, setSearchQuery] = useState("");

  const availableWeeks = useMemo(
    () => (Array.isArray(weeks) && weeks.length > 0 ? weeks : fetchedWeeks),
    [weeks, fetchedWeeks],
  );

  const effectiveWeekId =
    selectedWeekId &&
    availableWeeks.some((w) => (w._id || w.id) === selectedWeekId)
      ? selectedWeekId
      : currentWeek?._id ||
        availableWeeks[0]?._id ||
        availableWeeks[0]?.id ||
        "";

  // Keep real non-slot teachers list synced
  const realTeachersList = useMemo(() => {
    const source =
      availableTeachers.length > 0 ? availableTeachers : teachers || [];
    return source.filter((t) => t && !String(t.email || "").startsWith("slot_"));
  }, [availableTeachers, teachers]);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    if (!Array.isArray(weeks) || weeks.length === 0) {
      weeksService
        .getAll()
        .then((res) => {
          if (isMounted) setFetchedWeeks(res.data || []);
        })
        .catch(() => {});
    }

    if ((!teachers || teachers.length === 0) && availableTeachers.length === 0) {
      usersService
        .getTeachers()
        .then((res) => {
          if (isMounted) setAvailableTeachers(res.data || []);
        })
        .catch(() => {});
    }

    return () => {
      isMounted = false;
    };
  }, [isOpen, weeks, teachers, availableTeachers.length]);

  const handleReset = () => {
    setFile(null);
    setParsedTimetables([]);
    setStep("upload");
    setPreviewTimetable(null);
    setFilterAction("all");
    setSearchQuery("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (!selected.name.toLowerCase().endsWith(".pdf")) {
      toast.error("يرجى اختيار ملف بصيغة PDF فقط");
      return;
    }
    setFile(selected);
  };

  const handleUploadAndParse = async () => {
    if (!file) {
      toast.error("يرجى اختيار ملف PDF أولاً");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await schedulesService.importPdf(formData);
      const list = res.data?.timetables || [];

      if (list.length === 0) {
        toast.error("لم يتم العثور على جداول صالحة داخل الملف");
        return;
      }

      setParsedTimetables(list);
      setAvailableTeachers(res.data?.availableTeachers || teachers || []);
      setStep("review");
      setFilterAction("all");
      setSearchQuery("");
      toast.success(
        res.message || `تمت المقارنة واستخراج ${list.length} جدول بنجاح`,
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          "فشل قراءة ملف الـ PDF. تأكد من أن الملف يحتوي على نصوص جداول واضحة.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTimetable = (index, updates) => {
    setParsedTimetables((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
  };

  const handleConfirmImport = async () => {
    if (!effectiveWeekId) {
      toast.error("يرجى تحديد الأسبوع المستهدف أولاً");
      return;
    }

    const payloadTimetables = parsedTimetables.map((t) => {
      const safeAction =
        t.action === "assign" && !t.matchedTeacherId ? "vacant" : t.action;
      return {
        extractedName: t.extractedName,
        action: safeAction,
        targetTeacherId: safeAction === "assign" ? t.matchedTeacherId : null,
        subjects: t.subjects,
        entries: t.entries,
      };
    });

    setConfirming(true);
    try {
      const res = await schedulesService.confirmImportPdf({
        weekId: effectiveWeekId,
        timetables: payloadTimetables,
      });

      toast.success(res.message || "تم حفظ الجداول بنجاح بدون أي تكرار 🎉");
      if (onImportSuccess) onImportSuccess(res.data);
      handleReset();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل إتمام عملية الاستيراد");
    } finally {
      setConfirming(false);
    }
  };

  const stats = useMemo(() => {
    const assignReady = parsedTimetables.filter(
      (t) => t.action === "assign" && t.matchedTeacherId,
    ).length;
    const assignMissingTeacher = parsedTimetables.filter(
      (t) => t.action === "assign" && !t.matchedTeacherId,
    ).length;
    const vacant = parsedTimetables.filter((t) => t.action === "vacant").length;
    const existingVacant = parsedTimetables.filter(
      (t) => t.action === "vacant" && Boolean(t.existingTemplateId),
    ).length;
    const skipped = parsedTimetables.filter((t) => t.action === "skip").length;

    return {
      total: parsedTimetables.length,
      assign: assignReady + assignMissingTeacher,
      assignReady,
      vacant,
      existingVacant,
      newVacant: vacant - existingVacant,
      skipped,
      willImport: assignReady + assignMissingTeacher + vacant,
    };
  }, [parsedTimetables]);

  const assignedTeacherIds = useMemo(() => {
    const counts = new Map();
    parsedTimetables.forEach((t) => {
      if (t.action === "assign" && t.matchedTeacherId) {
        counts.set(
          t.matchedTeacherId,
          (counts.get(t.matchedTeacherId) || 0) + 1,
        );
      }
    });
    return counts;
  }, [parsedTimetables]);

  const filteredTimetables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parsedTimetables
      .map((tpl, idx) => ({ tpl, realIndex: idx }))
      .filter(({ tpl }) => {
        if (filterAction !== "all" && tpl.action !== filterAction) return false;
        if (!q) return true;
        const inName = tpl.extractedName?.toLowerCase().includes(q);
        const inMatched = tpl.matchedTeacherName?.toLowerCase().includes(q);
        const inSubj = tpl.subjects?.some((s) => s.toLowerCase().includes(q));
        return inName || inMatched || inSubj;
      });
  }, [parsedTimetables, filterAction, searchQuery]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!confirming && !loading) {
          handleReset();
          onClose();
        }
      }}
      title="📥 استيراد ومطابقة جداول المعلمين (PDF)"
      size="2xl"
      footer={
        step === "upload" ? (
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleUploadAndParse}
              disabled={!file || loading}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm rounded-xl shadow-sm disabled:opacity-50 inline-flex items-center gap-2 transition-all cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>جاري القراءة والمقارنة...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>تحليل الملف ومقارنة المعلمين</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between w-full gap-3">
            <button
              type="button"
              onClick={() => setStep("upload")}
              disabled={confirming}
              className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>ملف آخر</span>
            </button>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="text-xs text-slate-500 font-bold">
                {stats.assign} معلم • {stats.vacant} شاغر
              </span>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={confirming || stats.willImport === 0}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm rounded-xl shadow-sm disabled:opacity-50 inline-flex items-center gap-2 transition-all cursor-pointer"
              >
                {confirming ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>جاري الحفظ...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>اعتماد الحفظ ({stats.willImport})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )
      }
    >
      {/* ── STEP 1: UPLOAD ── */}
      {step === "upload" && (
        <div className="space-y-5">
          {/* How it works — simple 3 steps */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[11px] font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                1. رفع الملف
              </span>
              <p className="text-xs font-bold text-slate-800 pt-1">
                ملف جداول المعلمين PDF
              </p>
              <p className="text-[11px] text-slate-500">
                من aSc Timetables أو أي جدول نصي.
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                2. مقارنة ذكية
              </span>
              <p className="text-xs font-bold text-slate-800 pt-1">
                فحص معلمي المنصة
              </p>
              <p className="text-[11px] text-slate-500">
                المعلم المسجل يُربط جدوله تلقائياً، والمكرر يُدمج.
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[11px] font-black text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                3. شاغر فقط عند الحاجة
              </span>
              <p className="text-xs font-bold text-slate-800 pt-1">
                بدون أي تكرار
              </p>
              <p className="text-[11px] text-slate-500">
                فقط الجدول الذي ليس له معلم على المنصة يصبح شاغراً.
              </p>
            </div>
          </div>

          {/* Dropzone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-3xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 ${
              file
                ? "border-emerald-500 bg-emerald-50/40"
                : "border-slate-300 hover:border-emerald-400 hover:bg-slate-50/70"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              onChange={handleFileChange}
              className="hidden"
            />

            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-xs ${
                file
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {file ? (
                <FileText className="w-7 h-7" />
              ) : (
                <Upload className="w-7 h-7" />
              )}
            </div>

            <div>
              <p className="font-black text-sm text-slate-900">
                {file ? file.name : "اضغط لاختيار ملف PDF من جهازك"}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {file
                  ? `الحجم: ${(file.size / (1024 * 1024)).toFixed(2)} ميجابايت`
                  : "الحد الأقصى 25 ميجابايت"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── STEP 2: REVIEW & SMART MATCHING ── */}
      {step === "review" && (
        <div className="space-y-4">
          {/* Top Bar: Target Week + Summary Chips */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-700">
                تطبيق على أسبوع:
              </span>
              <select
                value={effectiveWeekId}
                onChange={(e) => setSelectedWeekId(e.target.value)}
                disabled={availableWeeks.length === 0}
                className="px-3 py-1.5 text-xs font-black bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                {availableWeeks.length === 0 ? (
                  <option value="">لا توجد أسابيع</option>
                ) : (
                  availableWeeks.map((w) => (
                    <option key={w._id || w.id} value={w._id || w.id}>
                      {w.label || `الأسبوع ${w.weekNumber}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Compact comparison summary */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200">
                {stats.assign} مطابق لمعلم
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                {stats.vacant} بدون معلم (شاغر)
                {stats.existingVacant > 0 && ` • ${stats.existingVacant} تحديث`}
              </span>
            </div>
          </div>

          {/* Filter Pills & Quick Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {[
                { key: "all", label: `الكل (${stats.total})` },
                { key: "assign", label: `مطابق لمعلم (${stats.assign})` },
                { key: "vacant", label: `شاغر (${stats.vacant})` },
                { key: "skip", label: `متخطى (${stats.skipped})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterAction(tab.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    filterAction === tab.key
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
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
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث باسم المعلم أو المادة..."
                className="w-full pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Timetable Cards List */}
          <div className="space-y-2.5 max-h-[48vh] overflow-y-auto pr-1">
            {filteredTimetables.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                لا توجد جداول تطابق التصفية الحالية
              </div>
            ) : (
              filteredTimetables.map(({ tpl, realIndex }) => {
                const isDuplicateTarget =
                  tpl.action === "assign" &&
                  tpl.matchedTeacherId &&
                  (assignedTeacherIds.get(tpl.matchedTeacherId) || 0) > 1;

                return (
                  <div
                    key={`${tpl.pageNumber}-${realIndex}`}
                    className={`p-3.5 rounded-2xl border transition-all space-y-3 ${
                      tpl.action === "assign"
                        ? "bg-blue-50/40 border-blue-200"
                        : tpl.action === "vacant"
                          ? "bg-amber-50/30 border-amber-200"
                          : "bg-slate-50 border-slate-200 opacity-60"
                    }`}
                  >
                    {/* Header row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-sm text-slate-900">
                            {tpl.extractedName}
                          </span>
                          <span className="text-[10px] font-bold bg-white border border-slate-200 px-2 py-0.5 rounded-md text-slate-500">
                            {tpl.entriesCount} حصة
                          </span>
                          {tpl.action === "assign" && tpl.matchConfidence >= 70 && (
                            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md">
                              تطابق {tpl.matchConfidence}%
                            </span>
                          )}
                          {tpl.action === "vacant" && tpl.existingTemplateId && (
                            <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-md">
                              تحديث شاغر موجود (بدون تكرار)
                            </span>
                          )}
                          {tpl.action === "vacant" && !tpl.existingTemplateId && (
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md">
                              شاغر جديد — لا يوجد معلم مطابق
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-500 truncate">
                          {tpl.subjects?.join("، ")}
                          {tpl.classes?.length > 0 &&
                            ` • الفصول: ${tpl.classes.slice(0, 4).join("، ")}${tpl.classes.length > 4 ? "..." : ""}`}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPreviewTimetable(tpl)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-blue-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl transition-colors cursor-pointer shrink-0 self-start sm:self-center"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>معاينة</span>
                      </button>
                    </div>

                    {/* Action Controls Row */}
                    <div className="pt-2.5 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      {/* 3-button segmented action toggle */}
                      <div className="inline-flex items-center bg-white border border-slate-200 p-0.5 rounded-xl self-start">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateTimetable(realIndex, { action: "assign" })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            tpl.action === "assign"
                              ? "bg-blue-600 text-white"
                              : "text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <UserCheck className="w-3 h-3" />
                          <span>معلم</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateTimetable(realIndex, { action: "vacant" })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            tpl.action === "vacant"
                              ? "bg-amber-600 text-white"
                              : "text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <ClipboardList className="w-3 h-3" />
                          <span>شاغر</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateTimetable(realIndex, { action: "skip" })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            tpl.action === "skip"
                              ? "bg-slate-700 text-white"
                              : "text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <SkipForward className="w-3 h-3" />
                          <span>تخطي</span>
                        </button>
                      </div>

                      {/* Teacher Dropdown when "assign" is active */}
                      {tpl.action === "assign" && (
                        <div className="flex flex-col gap-1 flex-1 sm:max-w-xs">
                          <select
                            value={tpl.matchedTeacherId || ""}
                            onChange={(e) =>
                              handleUpdateTimetable(realIndex, {
                                matchedTeacherId: e.target.value,
                                matchedTeacherName:
                                  realTeachersList.find(
                                    (t) => t._id === e.target.value,
                                  )?.name || "",
                              })
                            }
                            className={`w-full px-3 py-1.5 text-xs font-bold bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer border ${
                              !tpl.matchedTeacherId
                                ? "border-amber-400 text-amber-900"
                                : "border-blue-300 text-slate-900"
                            }`}
                          >
                            <option value="">-- اختر معلم من المنصة --</option>
                            {realTeachersList.map((t) => (
                              <option key={t._id} value={t._id}>
                                {t.name}
                                {t.subjects?.length > 0
                                  ? ` (${t.subjects.map((s) => s.name).join("، ")})`
                                  : ""}
                              </option>
                            ))}
                          </select>

                          {!tpl.matchedTeacherId && (
                            <span className="text-[10px] font-bold text-amber-700 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              اختر معلماً أو حوّله إلى &quot;شاغر&quot;
                            </span>
                          )}

                          {isDuplicateTarget && (
                            <span className="text-[10px] font-bold text-rose-700 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              هذا المعلم محدد لجدول آخر — سيُدمج الأول فقط
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ── PREVIEW SINGLE TIMETABLE ── */}
      {previewTimetable && (
        <Modal
          isOpen={Boolean(previewTimetable)}
          onClose={() => setPreviewTimetable(null)}
          title={`معاينة حصص: ${previewTimetable.extractedName}`}
          size="lg"
          footer={
            <button
              type="button"
              onClick={() => setPreviewTimetable(null)}
              className="px-5 py-2 text-xs font-bold bg-slate-900 text-white rounded-xl cursor-pointer"
            >
              إغلاق المعاينة
            </button>
          }
        >
          <div className="space-y-3">
            <p className="text-xs text-slate-500 font-bold">
              إجمالي الحصص:{" "}
              <span className="text-blue-700">
                {previewTimetable.entriesCount}
              </span>
            </p>

            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-white text-center">
                    <th className="p-2 border border-slate-700">اليوم</th>
                    {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                      <th key={p} className="p-2 border border-slate-700 w-24">
                        حصة {p}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS_ORDER.map((day) => (
                    <tr key={day} className="hover:bg-slate-50">
                      <td className="p-2 border border-slate-200 font-black text-center bg-slate-100 text-slate-800">
                        {day}
                      </td>
                      {[1, 2, 3, 4, 5, 6, 7].map((p) => {
                        const entry = (previewTimetable.entries || []).find(
                          (e) => e.day === day && Number(e.period) === p,
                        );
                        return (
                          <td
                            key={p}
                            className="p-1.5 border border-slate-200 text-center align-top"
                          >
                            {entry ? (
                              <div className="bg-blue-50 border border-blue-200 p-1 rounded-lg">
                                <p className="font-bold text-slate-900">
                                  {entry.className || "عام"}
                                </p>
                                <p className="text-[10px] text-blue-700 font-semibold">
                                  {entry.subjectName}
                                </p>
                              </div>
                            ) : (
                              <span className="text-slate-300 text-[10px]">
                                —
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
