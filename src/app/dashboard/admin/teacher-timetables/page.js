"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Sparkles,
  Trash2,
  Search,
  UserCheck,
  Upload,
  Plus,
  Edit3,
  Unlock,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { usersService } from "@/services/users.service";
import { weeksService, schedulesService } from "@/services/schedules.service";
import { subjectsService } from "@/services/subjects.service";
import { settingsService } from "@/services/settings.service";
import { timetableTemplatesService } from "@/services/timetableTemplates.service";
import TeacherTimetableGrid from "@/components/schedule/TeacherTimetableGrid";
import MasterTimetableGrid from "@/components/schedule/MasterTimetableGrid";
import PeriodTimingsModal from "@/components/schedule/PeriodTimingsModal";
import TemplateEntriesEditorModal from "@/components/schedule/TemplateEntriesEditorModal";
import PdfTimetableImportModal from "@/components/schedule/PdfTimetableImportModal";
import TeacherWeeklyPlanModal from "@/components/schedule/TeacherWeeklyPlanModal";
import ExportButtons from "@/components/schedule/ExportButtons";
import Modal from "@/components/ui/Modal";
import { Skeleton, ErrorBoundary } from "@/components/ui";

const COMMON_CLASSES = [
  "أول أول",
  "أول ثاني",
  "ثاني أول",
  "ثاني ثاني",
  "ثاني ثالث",
  "ثالث أول",
  "ثالث ثاني",
];

export default function AdminTeacherTimetablesPage() {
  const toast = useToast();

  const [activeMainTab, setActiveMainTab] = useState("master"); // 'master' | 'single' | 'templates'
  const [teachers, setTeachers] = useState([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [teacherSearchQuery, setTeacherSearchQuery] = useState("");
  const [weeks, setWeeks] = useState([]);
  const [selectedWeekId, setSelectedWeekId] = useState("");
  const [subjects, setSubjects] = useState([]);
  const [settings, setSettings] = useState(null);

  // Single teacher schedules & all-week schedules
  const [singleSchedules, setSingleSchedules] = useState([]);
  const [allWeekSchedules, setAllWeekSchedules] = useState([]);

  // Timetable Templates (Vacant Slots)
  const [templates, setTemplates] = useState([]);
  const [templatesMeta, setTemplatesMeta] = useState({
    duplicateCount: 0,
    legacySlotUsersCount: 0,
  });
  const [templateFilter, setTemplateFilter] = useState("all"); // "all" | "unclaimed" | "claimed"
  const [templateSearch, setTemplateSearch] = useState("");
  const [cleaningUp, setCleaningUp] = useState(false);
  const [newTemplateModalOpen, setNewTemplateModalOpen] = useState(false);
  const [newTemplateData, setNewTemplateData] = useState({
    name: "",
    subjects: [],
  });
  const [creatingTemplate, setCreatingTemplate] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedTemplateForAssign, setSelectedTemplateForAssign] =
    useState(null);
  const [targetTeacherId, setTargetTeacherId] = useState("");
  const [assigning, setAssigning] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [timingsModalOpen, setTimingsModalOpen] = useState(false);

  // Single Cell Edit Modal
  const [cellModalOpen, setCellModalOpen] = useState(false);
  const [activeDay, setActiveDay] = useState("");
  const [activePeriod, setActivePeriod] = useState(1);
  const [activeCellData, setActiveCellData] = useState({
    className: "",
    subject: "",
    room: "",
  });

  // Swap / Move Period States
  const [showSwapSection, setShowSwapSection] = useState(false);
  const [swapTargetDay, setSwapTargetDay] = useState("");
  const [swapTargetPeriod, setSwapTargetPeriod] = useState(1);
  const [swapping, setSwapping] = useState(false);

  // PDF Import Modal
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  // Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await timetableTemplatesService.getAll({ includeAll: true });
      setTemplates(res.data || []);
      if (res.meta) {
        setTemplatesMeta({
          duplicateCount: res.meta.duplicateCount || 0,
          legacySlotUsersCount: res.meta.legacySlotUsersCount || 0,
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchWeekData = useCallback(
    async (weekId = selectedWeekId) => {
      if (!weekId) return;
      try {
        setLoading(true);
        const res = await schedulesService.getByWeek(weekId);
        const raw = res.data?.schedules || [];
        // Deduplicate to guarantee clean rendering
        const seen = new Set();
        const clean = [];
        for (const s of raw) {
          const key = `${s.day}_${s.period}_${s.teacher?._id || s.teacher || s.customTeacherName || ""}_${(s.className || "").trim()}`;
          if (!seen.has(key)) {
            seen.add(key);
            clean.push(s);
          }
        }
        setAllWeekSchedules(clean);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    },
    [selectedWeekId],
  );

  const fetchTeacherSchedule = useCallback(
    async (teacherId = selectedTeacherId, weekId = selectedWeekId) => {
      if (!teacherId || !weekId) return;
      try {
        const res = await schedulesService.getTeacherTimetable(teacherId, weekId);
        const raw = res.data?.schedules || [];
        // Deduplicate to guarantee strictly 1 schedule per slot
        const seen = new Set();
        const clean = [];
        for (const s of raw) {
          const key = `${s.day}_${s.period}`;
          if (!seen.has(key)) {
            seen.add(key);
            clean.push(s);
          }
        }
        setSingleSchedules(clean);
      } catch {
        toast.error("فشل جلب جدول حصص المعلم");
      }
    },
    [selectedTeacherId, selectedWeekId, toast],
  );

  // 1. Load Initial Metadata
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const [teachersRes, weeksRes, currentWeekRes, subjectsRes, settingsRes] =
          await Promise.all([
            usersService.getTeachers(),
            weeksService.getAll(),
            weeksService.getCurrent(),
            subjectsService.getAll({ isActive: true }),
            settingsService.get(),
          ]);

        if (cancelled) return;
        const rawTeachers = teachersRes.data || [];
        const teachersList = rawTeachers.filter(
          (t) => t && !String(t.email || "").startsWith("slot_"),
        );
        const weeksList = weeksRes.data || [];
        const currentWeek = currentWeekRes.data || weeksList[0] || null;
        setTeachers(teachersList);
        setWeeks(weeksList);
        setSubjects(subjectsRes.data || []);
        setSettings(settingsRes.data || null);

        if (teachersList.length > 0) {
          const urlTeacherId =
            typeof window !== "undefined"
              ? new URLSearchParams(window.location.search).get("teacherId")
              : null;
          const target = urlTeacherId
            ? teachersList.find((t) => t._id === urlTeacherId)
            : null;
          if (target) {
            setSelectedTeacherId(target._id);
            setActiveMainTab("single");
          } else {
            setSelectedTeacherId(teachersList[0]._id);
          }
        }
        if (currentWeek?._id) setSelectedWeekId(currentWeek._id);
      } catch {
        if (!cancelled) toast.error("فشل تحميل البيانات الأساسية");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    init();
    Promise.resolve().then(() => {
      if (!cancelled) fetchTemplates();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchTemplates, toast]);

  const handleCleanupDuplicates = async () => {
    setCleaningUp(true);
    try {
      const res = await timetableTemplatesService.cleanupDuplicates();
      toast.success(res.message || "تم تنظيف المكررات والشواغر القديمة بنجاح");
      const [teachersRes] = await Promise.all([
        usersService.getTeachers(),
        fetchTemplates(),
        fetchWeekData(selectedWeekId),
      ]);
      const cleanTeachers = (teachersRes.data || []).filter(
        (t) => t && !String(t.email || "").startsWith("slot_"),
      );
      setTeachers(cleanTeachers);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل تنظيف المكررات");
    } finally {
      setCleaningUp(false);
    }
  };

  const handleQuickAssignSuggested = async (tpl) => {
    if (!tpl?.suggestedTeacher?._id) return;
    setAssigning(true);
    try {
      const res = await timetableTemplatesService.assignToTeacher(
        tpl._id,
        tpl.suggestedTeacher._id,
        selectedWeekId || undefined,
      );
      toast.success(res.message || "تم ربط الجدول بالمعلم المسجل بنجاح");
      fetchTemplates();
      fetchWeekData(selectedWeekId);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل ربط الجدول");
    } finally {
      setAssigning(false);
    }
  };

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (templateFilter === "unclaimed" && tpl.isClaimed) return false;
      if (templateFilter === "claimed" && !tpl.isClaimed) return false;
      if (!q) return true;
      const matchName = tpl.name?.toLowerCase().includes(q);
      const matchClaimed = tpl.claimedBy?.name?.toLowerCase().includes(q);
      const matchSubj = tpl.subjects?.some((s) =>
        s.name?.toLowerCase().includes(q),
      );
      return matchName || matchClaimed || matchSubj;
    });
  }, [templates, templateFilter, templateSearch]);

  useEffect(() => {
    if (!selectedWeekId) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchWeekData(selectedWeekId);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedWeekId, fetchWeekData]);

  useEffect(() => {
    if (!selectedTeacherId || !selectedWeekId) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchTeacherSchedule(selectedTeacherId, selectedWeekId);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedTeacherId, selectedWeekId, fetchTeacherSchedule]);

  const selectedTeacher = teachers.find((t) => t._id === selectedTeacherId);
  const selectedWeek = weeks.find((w) => w._id === selectedWeekId);

  // Calculate teacher weekly periods count
  const teacherClassCounts = {};
  allWeekSchedules.forEach((s) => {
    const tId = s.teacher?._id || (typeof s.teacher === "string" ? s.teacher : null);
    if (tId) {
      teacherClassCounts[tId] = (teacherClassCounts[tId] || 0) + 1;
    }
  });

  // Filter teachers for tab 2
  const filteredTeachersForTab = teachers.filter((t) => {
    if (!teacherSearchQuery.trim()) return true;
    const q = teacherSearchQuery.toLowerCase();
    const matchName = t.name?.toLowerCase().includes(q);
    const matchSubj = t.subjects?.some((s) => s.name?.toLowerCase().includes(q));
    return matchName || matchSubj;
  });

  // Single View Cell Click
  const handleCellClick = (currentCell, day, period) => {
    setActiveDay(day);
    setActivePeriod(Number(period) || 1);
    setShowSwapSection(false);
    setSwapTargetDay(day);
    setSwapTargetPeriod(Number(period) === 1 ? 2 : 1);

    const defaultSubjectId =
      selectedTeacher?.subjects && selectedTeacher.subjects.length > 0
        ? selectedTeacher.subjects[0]._id || selectedTeacher.subjects[0]
        : subjects[0]?._id || "";

    if (currentCell) {
      setActiveCellData({
        className: currentCell.className || "",
        subject:
          currentCell.subject?._id || currentCell.subject || defaultSubjectId,
        room: currentCell.room || "",
      });
    } else {
      setActiveCellData({ className: "", subject: defaultSubjectId, room: "" });
    }
    setCellModalOpen(true);
  };

  const handleExecuteSwap = async () => {
    if (
      swapTargetDay === activeDay &&
      Number(swapTargetPeriod) === Number(activePeriod)
    ) {
      toast.error("يرجى اختيار يوم أو حصة مختلفة للنقل أو التبديل");
      return;
    }

    setSwapping(true);
    try {
      const res = await schedulesService.swapPeriod({
        weekId: selectedWeekId,
        teacherId: selectedTeacherId,
        fromDay: activeDay,
        fromPeriod: activePeriod,
        toDay: swapTargetDay,
        toPeriod: Number(swapTargetPeriod),
      });

      toast.success(res.message || "تم نقل / تبديل الحصة بنجاح ✅");
      setCellModalOpen(false);
      setShowSwapSection(false);
      fetchTeacherSchedule(selectedTeacherId, selectedWeekId);
      fetchWeekData(selectedWeekId);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل نقل أو تبديل الحصة");
    } finally {
      setSwapping(false);
    }
  };

  const persistSingleTimetable = async (updatedSchedules) => {
    if (!selectedTeacherId || !selectedWeekId) return;
    setSaving(true);
    try {
      // Deduplicate entries strictly before sending
      const seen = new Set();
      const payloadEntries = [];
      for (const s of updatedSchedules) {
        const key = `${s.day}_${Number(s.period)}`;
        if (!seen.has(key)) {
          seen.add(key);
          payloadEntries.push({
            day: s.day,
            period: Number(s.period),
            subject: s.subject?._id || s.subject,
            className: (s.className || "").trim(),
            room: (s.room || "").trim(),
            lessonTitle: s.lessonTitle || "",
            homework: s.homework || "",
            activities: s.activities || "",
            notes: s.notes || "",
          });
        }
      }

      await schedulesService.saveTeacherTimetable({
        teacherId: selectedTeacherId,
        weekId: selectedWeekId,
        entries: payloadEntries,
      });

      await fetchWeekData(selectedWeekId);
      return true;
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل الحفظ التلقائي");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCellData = async (e) => {
    e?.preventDefault();
    if (!activeCellData.className.trim()) {
      toast.error("يرجى تحديد أو كتابة اسم الفصل/الصف");
      return;
    }

    const fullSubject = subjects.find((s) => s._id === activeCellData.subject);
    const cellObj = {
      day: activeDay,
      period: Number(activePeriod),
      subject: fullSubject || activeCellData.subject,
      className: activeCellData.className.trim(),
      room: activeCellData.room.trim(),
      teacher: selectedTeacherId,
      week: selectedWeekId,
    };

    // Filter out any existing cell for this slot to eliminate duplicates
    const filtered = singleSchedules.filter(
      (s) => !(s.day === activeDay && Number(s.period) === Number(activePeriod)),
    );
    const updated = [...filtered, cellObj];

    const saved = await persistSingleTimetable(updated);
    if (!saved) return;
    setSingleSchedules(updated);
    setCellModalOpen(false);
    toast.success(
      "تم حفظ الحصة (" +
        activePeriod +
        ") يوم " +
        activeDay +
        " — " +
        activeCellData.className,
    );
  };

  // Create Timetable Template (No fake user!)
  const handleCreateTemplate = async (e) => {
    e?.preventDefault();
    if (!newTemplateData.name.trim()) {
      toast.error("يرجى إدخال اسم الجدول الشاغر (مثال: معلم رياضيات - شاغر 1)");
      return;
    }
    setCreatingTemplate(true);
    try {
      const res = await timetableTemplatesService.create({
        name: newTemplateData.name.trim(),
        subjects: newTemplateData.subjects,
      });

      toast.success(res.message || "تم إنشاء الجدول الشاغر بنجاح ✅");
      setNewTemplateModalOpen(false);
      setNewTemplateData({ name: "", subjects: [] });
      fetchTemplates();

      // Automatically open editor for newly created template
      if (res.data?._id) {
        setEditingTemplate(res.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل إنشاء الجدول الشاغر");
    } finally {
      setCreatingTemplate(false);
    }
  };

  // Assign template to existing registered teacher
  const handleAssignTemplate = async (e) => {
    e?.preventDefault();
    if (!selectedTemplateForAssign || !targetTeacherId) {
      toast.error("يرجى اختيار المعلم المستهدف للتعيين");
      return;
    }
    setAssigning(true);
    try {
      const res = await timetableTemplatesService.assignToTeacher(
        selectedTemplateForAssign._id,
        targetTeacherId,
        selectedWeekId || undefined,
      );

      toast.success(res.message || "تم تعيين الجدول للمعلم بنجاح ✅");
      setAssignModalOpen(false);
      setSelectedTemplateForAssign(null);
      setTargetTeacherId("");

      const teachersRes = await usersService.getTeachers();
      setTeachers(
        (teachersRes.data || []).filter(
          (t) => t && !String(t.email || "").startsWith("slot_"),
        ),
      );
      fetchTemplates();
      fetchWeekData(selectedWeekId);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل تعيين الجدول");
    } finally {
      setAssigning(false);
    }
  };

  // Delete vacant template
  const handleDeleteTemplate = async (templateId, templateName) => {
    if (
      !window.confirm(`هل أنت متأكد من حذف الجدول الشاغر "${templateName}"؟`)
    ) {
      return;
    }
    try {
      await timetableTemplatesService.remove(templateId);
      toast.success("تم حذف الجدول الشاغر بنجاح");
      fetchTemplates();
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل حذف الجدول");
    }
  };

  // Unclaim / release template
  const handleUnclaimTemplate = async (templateId, templateName) => {
    if (
      !window.confirm(
        `هل تريد إلغاء تعيين الجدول "${templateName}" وإتاحته كجدول شاغر مجدداً؟`,
      )
    ) {
      return;
    }
    try {
      await timetableTemplatesService.unclaim(templateId);
      toast.success("تم إلغاء تعيين الجدول وأصبح متاحاً للاختيار بنجاح ✅");
      fetchTemplates();
      fetchWeekData(selectedWeekId);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل إلغاء تعيين الجدول");
    }
  };

  const handleClearCell = async () => {
    const updated = singleSchedules.filter(
      (s) =>
        !(s.day === activeDay && Number(s.period) === Number(activePeriod)),
    );
    setSingleSchedules(updated);
    setCellModalOpen(false);
    const saved = await persistSingleTimetable(updated);
    if (saved) {
      toast.info("تم تفريغ الحصة (" + activePeriod + ") يوم " + activeDay);
    }
  };

  const handleMasterScheduleUpdated = () => {
    fetchWeekData(selectedWeekId);
    if (selectedTeacherId) {
      fetchTeacherSchedule(selectedTeacherId, selectedWeekId);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/80 p-3 sm:p-5 lg:p-8 space-y-5 sm:space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-800 border border-blue-200 px-3 py-1 rounded-full text-xs font-bold mb-1.5">
            <span>🗓️ النظام المدرسي لتوزيع الحصص والجداول</span>
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight">
            إدارة وتوزيع جداول المعلمين
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-0.5">
            الجدول العام المجمع للمدرسة، جداول المعلمين الفردية للطباعة، وإدارة الجداول الشاغرة.
          </p>
        </div>

        {/* Global Action / Export based on active tab */}
        <div className="flex items-center gap-2 flex-wrap">
          {activeMainTab !== "templates" && (
            <ExportButtons
              targetElementId={
                activeMainTab === "master"
                  ? "master-timetable-export-container"
                  : "teacher-paper-timetable-container"
              }
              weekLabel={
                activeMainTab === "master"
                  ? "الخطة_العامة_للمدرسة_" + (selectedWeek?.label || "")
                  : "خطة_المعلم_" +
                    (selectedTeacher?.name?.replace(/\s+/g, "_") || "") +
                    "_" +
                    (selectedWeek?.label || "")
              }
            />
          )}
        </div>
      </div>

      {/* 3 Main Distinct Sections Navigation */}
      <section className="bg-white rounded-3xl p-3.5  sm:p-4 border border-slate-200 shadow-sm space-y-4 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* Tab 1: Master School Timetable */}
          <button
            type="button"
            onClick={() => setActiveMainTab("master")}
            className={`p-3.5 rounded-2xl border-slate-900  text-right transition-all cursor-pointer flex items-center gap-3 border-2 ${
              activeMainTab === "master"
                ? "bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-900/10"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            <span className="text-2xl">🏫</span>
            <div className="min-w-0">
              <p className="font-black text-xs sm:text-sm">الجدول العام للمدرسة</p>
              <p className={`text-[11px] truncate mt-0.5 ${activeMainTab === "master" ? "text-slate-300" : "text-gray-400"}`}>
                توزيع حصص المعلمين والفصول مجمعة
              </p>
            </div>
          </button>

          {/* Tab 2: Single Teacher Timetables */}
          <button
            type="button"
            onClick={() => setActiveMainTab("single")}
            className={`p-3.5 rounded-2xl   text-right transition-all cursor-pointer flex items-center gap-3 border-2  ${
              activeMainTab === "single"
                ? "bg-blue-600 text-white border-blue-600 shadow-md ring-2 ring-blue-600/20"
                : "bg-slate-50 text-slate-700 border-blue-600 hover:bg-slate-100"
            }`}
          >
            <span className="text-2xl">👨‍🏫</span>
            <div className="min-w-0">
              <p className="font-black text-xs sm:text-sm">جداول المعلمين الفردية</p>
              <p className={`text-[11px] truncate mt-0.5 ${activeMainTab === "single" ? "text-blue-100" : "text-gray-400"}`}>
                استعراض وطباعة جدول كل معلم أسبوعياً
              </p>
            </div>
          </button>

          {/* Tab 3: Vacant Slots & PDF Import */}
          <button
            type="button"
            onClick={() => {
              setActiveMainTab("templates");
              fetchTemplates();
            }}
            className={`p-3.5 rounded-2xl text-right transition-all cursor-pointer flex items-center gap-3 border-2 ${
              activeMainTab === "templates"
                ? "bg-emerald-600 text-white border-emerald-600 shadow-md ring-2 ring-emerald-600/20"
                : "bg-slate-50 text-slate-700 border-emerald-600 hover:bg-slate-100"
            }`}
          >
            <span className="text-2xl">📋</span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-black text-xs sm:text-sm">الجداول الشاغرة والاستيراد</p>
                {templates.filter((t) => !t.isClaimed).length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-emerald-800 text-white">
                    {templates.filter((t) => !t.isClaimed).length}
                  </span>
                )}
              </div>
              <p className={`text-[11px] truncate mt-0.5 ${activeMainTab === "templates" ? "text-emerald-100" : "text-gray-400"}`}>
                إدارة الشواغر واستيراد الجداول من PDF
              </p>
            </div>
          </button>
        </div>

        {/* Global Week Selector for Tab 1 & Tab 2 */}
        {activeMainTab !== "templates" && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">📅 الأسبوع الدراسي المحدد:</span>
              <select
                value={selectedWeekId}
                onChange={(e) => setSelectedWeekId(e.target.value)}
                className="px-3.5 py-1.5 text-xs font-black text-blue-900 bg-blue-50 border border-blue-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                {weeks.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
              <span>💡</span>
              <span>
                {activeMainTab === "master"
                  ? "الجدول العام يتيح لك رؤية المدرسة كخلية واحدة والتعيين السريع بنقرة على أي حصة."
                  : "اختر أي معلم من القائمة أدناه لعرض جدوله الورقي وتعديل حصصه أو طباعته."}
              </span>
            </div>
          </div>
        )}
      </section>

      <main className="rounded-[1.75rem] border border-slate-200 bg-white shadow-sm overflow-hidden">
      <ErrorBoundary title="تعذر عرض جدول الحصص">
        {loading && !allWeekSchedules.length ? (
          <div className="bg-white rounded-2xl p-8 border border-gray-100 shadow-sm space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : activeMainTab === "master" ? (
          /* ========================================================== */
          /* TAB 1: MASTER SCHOOL TIMETABLE GRID (All Teachers & Classes)*/
          /* ========================================================== */
          <MasterTimetableGrid
            week={selectedWeek}
            schedules={allWeekSchedules}
            teachers={teachers}
            subjects={subjects}
            settings={settings}
            onScheduleUpdated={handleMasterScheduleUpdated}
            onOpenTimingsModal={() => setTimingsModalOpen(true)}
          />
        ) : activeMainTab === "single" ? (
          /* ========================================================== */
          /* TAB 2: SINGLE TEACHER OFFICIAL TIMETABLE                    */
          /* ========================================================== */
          <div className="space-y-4 p-4 sm:p-5">
            {/* Teacher Selection Bar with Search & Quick Chips */}
            <section className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3 no-print">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-slate-900">اختر المعلم لعرض جدوله:</span>
                  <span className="text-xs font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-lg">
                    {teachers.length} معلماً
                  </span>
                </div>

                {/* Teacher Search Input */}
                <div className="relative min-w-[220px]">
                  <input
                    type="text"
                    value={teacherSearchQuery}
                    onChange={(e) => setTeacherSearchQuery(e.target.value)}
                    placeholder="بحث باسم المعلم أو المادة..."
                    className="w-full pr-8 pl-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold"
                  />
                  <span className="absolute right-2.5 top-2 text-slate-400 text-xs">🔍</span>
                </div>
              </div>

              {/* Horizontal Scrollable Teacher Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                {filteredTeachersForTab.map((t) => {
                  const isSelected = t._id === selectedTeacherId;
                  const count = teacherClassCounts[t._id] || 0;
                  return (
                    <button
                      key={t._id}
                      type="button"
                      onClick={() => setSelectedTeacherId(t._id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer flex items-center gap-2 flex-shrink-0 ${
                        isSelected
                          ? "bg-blue-600 text-white shadow-md shadow-blue-500/20 ring-2 ring-blue-600 ring-offset-1"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <span>👨‍🏫</span>
                      <span>{t.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                          isSelected
                            ? "bg-blue-800 text-white"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {count} حصة
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Selected Teacher Details Card & Timetable Grid */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-3 no-print">
                <div>
                  <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                    <span>👨‍🏫</span>
                    <span>جدول الحصص الأسبوعي: {selectedTeacher?.name}</span>
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {selectedTeacher?.subjects && selectedTeacher.subjects.length > 0
                      ? `المواد: ${selectedTeacher.subjects.map((s) => s.name).join("، ")}`
                      : "المعلم"}
                    {" • "}
                    <span className="text-blue-700 font-bold">
                      إجمالي الحصص المسندة: {singleSchedules.length} حصة في الأسبوع
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setPlanModalOpen(true)}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    title="استعراض دفتر تحضير وخطط المعلم"
                  >
                    <span>📋</span>
                    <span>دفتر تحضير الدروس</span>
                  </button>
                </div>
              </div>

              {/* The Clean Weekly Timetable Grid without plan clutter */}
              <TeacherTimetableGrid
                teacher={selectedTeacher}
                week={selectedWeek}
                schedules={singleSchedules}
                settings={settings}
                onCellClick={handleCellClick}
                editable={true}
                showPlanStatus={false}
                containerId="teacher-paper-timetable-container"
              />
            </div>
          </div>
        ) : (
          /* ========================================================== */
          /* TAB 3: CLEAN VACANT SLOTS & PDF IMPORT                     */
          /* ========================================================== */
          <div className="space-y-5 p-4 sm:p-6">
            {/* Simple Action Header */}
            <div className="rounded-3xl bg-gradient-to-bl from-slate-900 via-emerald-950 to-teal-950 text-white p-5 sm:p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-lg sm:text-xl font-black">
                  إدارة الجداول الشاغرة واستيراد PDF
                </h3>
                <p className="text-xs text-emerald-100/85 max-w-xl leading-relaxed">
                  الشاغر مخصص فقط للمعلّم غير المسجل على المنصة بعد. عند استيراد
                  PDF، يتم ربط المعلمين المسجلين تلقائياً ومنع أي تكرار.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPdfModalOpen(true)}
                  className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-sm transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>استيراد ومطابقة PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNewTemplateModalOpen(true)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-900 font-black text-xs rounded-xl shadow-sm transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة شاغر يدوي</span>
                </button>
              </div>
            </div>

            {/* Duplicate & Legacy Fake Teacher Cleanup Alert */}
            {(templatesMeta.duplicateCount > 0 ||
              templatesMeta.legacySlotUsersCount > 0) && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-amber-950">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-0.5">
                    <p className="font-black">
                      يوجد تكرارات أو حسابات شواغر قديمة بحاجة للتنظيف
                    </p>
                    <p className="text-amber-800">
                      {templatesMeta.duplicateCount > 0 &&
                        `${templatesMeta.duplicateCount} جدول شاغر مكرر`}
                      {templatesMeta.duplicateCount > 0 &&
                        templatesMeta.legacySlotUsersCount > 0 &&
                        " • "}
                      {templatesMeta.legacySlotUsersCount > 0 &&
                        `${templatesMeta.legacySlotUsersCount} حساب معلم وهمي/مكرر من استيرادات سابقة`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCleanupDuplicates}
                  disabled={cleaningUp}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${cleaningUp ? "animate-spin" : ""}`}
                  />
                  <span>
                    {cleaningUp
                      ? "جاري التنظيف..."
                      : "تنظيف المكررات الآن"}
                  </span>
                </button>
              </div>
            )}

            {/* Clean Filter Tabs + Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                {[
                  { key: "all", label: `الكل (${templates.length})` },
                  {
                    key: "unclaimed",
                    label: `متاح كشاغر (${templates.filter((t) => !t.isClaimed).length})`,
                  },
                  {
                    key: "claimed",
                    label: `تم تعيينه (${templates.filter((t) => t.isClaimed).length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTemplateFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      templateFilter === tab.key
                        ? "bg-slate-900 text-white shadow-2xs"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={templateSearch}
                    onChange={(e) => setTemplateSearch(e.target.value)}
                    placeholder="بحث باسم الشاغر أو المادة..."
                    className="w-full pr-8 pl-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                {templates.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCleanupDuplicates}
                    disabled={cleaningUp}
                    title="فحص وإزالة أي شواغر مكررة"
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span className="hidden sm:inline">فحص التكرار</span>
                  </button>
                )}
              </div>
            </div>

            {/* Templates Grid */}
            {filteredTemplates.length === 0 ? (
              <div className="bg-slate-50/70 rounded-3xl p-10 border border-dashed border-slate-300 text-center space-y-3">
                <h4 className="text-sm font-black text-slate-800">
                  {templates.length === 0
                    ? "لا توجد جداول شاغرة حالياً"
                    : "لا توجد نتائج تطابق الفلتر الحالي"}
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {templates.length === 0
                    ? "عند استيراد ملف PDF، أي معلم غير مسجل على المنصة سيظهر هنا تلقائياً كجدول شاغر حتى يسجل."
                    : "جرّب تغيير التبويب أو مسح كلمة البحث."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl._id}
                    className={`bg-white border rounded-2xl p-4 transition-all flex flex-col justify-between gap-3.5 ${
                      tpl.isClaimed
                        ? "border-slate-200 bg-slate-50/50"
                        : tpl.suggestedTeacher
                          ? "border-blue-300 shadow-xs"
                          : "border-emerald-200 hover:border-emerald-400 hover:shadow-md"
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap mb-1">
                            {tpl.isClaimed ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                                معيّن: {tpl.claimedBy?.name || "معلم"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                شاغر متاح
                              </span>
                            )}
                            {tpl.isDuplicate && (
                              <span className="text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full">
                                مكرر
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-black text-slate-900 truncate">
                            {tpl.name}
                          </h4>
                        </div>
                        <span className="bg-slate-100 text-slate-700 font-black text-[11px] px-2.5 py-1 rounded-lg shrink-0">
                          {tpl.entries?.length || 0} حصة
                        </span>
                      </div>

                      {/* Smart suggestion if teacher ALREADY exists on platform */}
                      {!tpl.isClaimed && tpl.suggestedTeacher && (
                        <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold text-blue-700">
                              هذا المعلم مسجل على المنصة بالفعل:
                            </p>
                            <p className="text-xs font-black text-blue-950 truncate">
                              {tpl.suggestedTeacher.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleQuickAssignSuggested(tpl)}
                            disabled={assigning}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            ربط فوري
                          </button>
                        </div>
                      )}

                      {/* Subjects */}
                      {tpl.subjects?.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {tpl.subjects.map((sub) => (
                            <span
                              key={sub._id}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-md border"
                              style={{
                                backgroundColor:
                                  (sub.color || "#3b82f6") + "15",
                                borderColor: (sub.color || "#3b82f6") + "30",
                                color: sub.color || "#1e40af",
                              }}
                            >
                              {sub.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Clean Actions */}
                    <div className="pt-2.5 border-t border-slate-100 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingTemplate(tpl)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        title="تعديل الحصص"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>الحصص</span>
                      </button>

                      {tpl.isClaimed ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleUnclaimTemplate(tpl._id, tpl.name)
                          }
                          className="flex-1 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>إتاحة كشاغر</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTemplateForAssign(tpl);
                            setTargetTeacherId(tpl.suggestedTeacher?._id || "");
                            setAssignModalOpen(true);
                          }}
                          className="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>تعيين لمعلم</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl._id, tpl.name)}
                        className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl cursor-pointer"
                        title="حذف الشاغر"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </ErrorBoundary>
      </main>

      {/* Single Cell Edit Modal */}
      <Modal
        isOpen={cellModalOpen}
        onClose={() => setCellModalOpen(false)}
        title={"تحديد الحصة (" + activePeriod + ") - يوم " + activeDay}
        size="md"
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={handleClearCell}
              className="px-4 py-2 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition-colors cursor-pointer"
            >
              تفريغ الحصة
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCellModalOpen(false)}
                className="px-4 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSaveCellData}
                disabled={saving}
                className="px-5 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {saving ? "جاري الحفظ..." : "تأكيد التعيين"}
              </button>
            </div>
          </div>
        }
      >
        <form onSubmit={handleSaveCellData} className="space-y-4">
          <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 text-xs text-blue-900 font-semibold flex items-center justify-between">
            <span>المعلم: {selectedTeacher?.name}</span>
            <span>
              اليوم: {activeDay} | الحصة: {activePeriod}
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              اختيار سريع للصف / الفصل:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_CLASSES.map((cls) => (
                <button
                  type="button"
                  key={cls}
                  onClick={() =>
                    setActiveCellData({ ...activeCellData, className: cls })
                  }
                  className={
                    "px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer " +
                    (activeCellData.className === cls
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200")
                  }
                >
                  {cls}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              اسم الفصل / الصف <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={activeCellData.className}
              onChange={(e) =>
                setActiveCellData({
                  ...activeCellData,
                  className: e.target.value,
                })
              }
              required
              placeholder="مثال: ثاني ثاني / أول أول / 3-2"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              المادة الدراسية
            </label>
            <select
              value={activeCellData.subject}
              onChange={(e) =>
                setActiveCellData({
                  ...activeCellData,
                  subject: e.target.value,
                })
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              القاعة أو المعمل (اختياري)
            </label>
            <input
              type="text"
              value={activeCellData.room}
              onChange={(e) =>
                setActiveCellData({ ...activeCellData, room: e.target.value })
              }
              placeholder="مثال: معمل الحاسب 1 / قاعة 4"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          {/* Swap / Move Period Section */}
          <div className="pt-3 border-t border-gray-200">
            {!showSwapSection ? (
              <button
                type="button"
                onClick={() => {
                  setShowSwapSection(true);
                  setSwapTargetDay(activeDay || settings?.workDays?.[0] || "الأحد");
                  setSwapTargetPeriod(activePeriod === 1 ? 2 : 1);
                }}
                className="text-xs font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer w-full justify-center"
              >
                <span>🔄</span>
                <span>
                  نقل أو تبديل هذه الحصة (مع الحفاظ التام على بيانات الدرس
                  والواجب)
                </span>
              </button>
            ) : (
              <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-blue-950 flex items-center gap-1.5">
                    <span>🔄</span>
                    <span>نقل / تبديل الحصة دون فقدان بيانات الدرس:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSwapSection(false)}
                    className="text-gray-400 hover:text-gray-600 text-xs font-bold cursor-pointer"
                  >
                    ✕ إلغاء
                  </button>
                </div>
                <p className="text-[11px] text-blue-800 leading-relaxed">
                  سيتم نقل محتويات الحصة (الفصل، المادة، عنوان الدرس، والواجب)
                  بالكامل إلى الموقع الجديد دون أي ضياع. وإذا كانت الحصة
                  المستهدفة تحتوي على حصة أخرى، سيتم تبديلهما معاً فوراً.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      اليوم المستهدف:
                    </label>
                    <select
                      value={swapTargetDay}
                      onChange={(e) => setSwapTargetDay(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      {(
                        settings?.workDays || [
                          "الأحد",
                          "الإثنين",
                          "الثلاثاء",
                          "الأربعاء",
                          "الخميس",
                        ]
                      ).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      الحصة المستهدفة:
                    </label>
                    <select
                      value={swapTargetPeriod}
                      onChange={(e) =>
                        setSwapTargetPeriod(Number(e.target.value))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      {Array.from(
                        { length: settings?.periodsCount || 6 },
                        (_, i) => i + 1,
                      ).map((p) => (
                        <option key={p} value={p}>
                          حصة {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExecuteSwap}
                  disabled={swapping}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl shadow-xs disabled:opacity-60 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {swapping
                    ? "جاري النقل والتبديل..."
                    : "تأكيد النقل أو التبديل 🔄"}
                </button>
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Period Timings Customization Modal */}
      <PeriodTimingsModal
        isOpen={timingsModalOpen}
        onClose={() => setTimingsModalOpen(false)}
        settings={settings}
        onSettingsUpdated={(newSettings) => setSettings(newSettings)}
      />

      {/* Template Entries Visual Editor Modal */}
      <TemplateEntriesEditorModal
        isOpen={Boolean(editingTemplate)}
        onClose={() => setEditingTemplate(null)}
        template={editingTemplate}
        subjects={subjects}
        onSaved={fetchTemplates}
      />

      {/* Modal: Create Vacant Template */}
      <Modal
        isOpen={newTemplateModalOpen}
        onClose={() => {
          setNewTemplateModalOpen(false);
          setNewTemplateData({ name: "", subjects: [] });
        }}
        title="➕ إنشاء جدول شاغر جديد (قالب مستقل)"
        size="md"
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={() => {
                setNewTemplateModalOpen(false);
                setNewTemplateData({ name: "", subjects: [] });
              }}
              className="px-4 py-2.5 text-sm text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleCreateTemplate}
              disabled={creatingTemplate || !newTemplateData.name.trim()}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl shadow-sm disabled:opacity-50 flex items-center gap-2 transition-all cursor-pointer"
            >
              {creatingTemplate ? (
                <>
                  <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  <span>جاري الإنشاء...</span>
                </>
              ) : (
                <>
                  <span>➕</span>
                  <span>إنشاء والبدء بتعبئة الحصص</span>
                </>
              )}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-900 font-medium leading-relaxed">
            <span className="font-black">💡 ميزة النظام الجديد:</span> هذا
            الجدول لا ينشئ مستخدماً وهمياً في النظام! بعد إنشائه، ستفتح لك شاشة
            بصرية لتعبئة الحصص فوراً.
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              اسم الجدول / الشاغر <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={newTemplateData.name}
              onChange={(e) =>
                setNewTemplateData({ ...newTemplateData, name: e.target.value })
              }
              placeholder="مثال: معلم رياضيات - شاغر 1 / معلم لغة عربية جديد"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none font-bold"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              المواد الدراسية المرتبطة بهذا الجدول
            </label>
            <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-1">
              {subjects.map((s) => {
                const isSelected = newTemplateData.subjects.includes(s._id);
                return (
                  <button
                    key={s._id}
                    type="button"
                    onClick={() => {
                      setNewTemplateData((prev) => ({
                        ...prev,
                        subjects: isSelected
                          ? prev.subjects.filter((id) => id !== s._id)
                          : [...prev.subjects, s._id],
                      }));
                    }}
                    className={`p-2 rounded-xl border text-right text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      isSelected
                        ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-black shadow-2xs"
                        : "bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: s.color || "#3b82f6" }}
                    />
                    <span className="truncate">{s.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal: Assign Template to Existing Registered Teacher */}
      <Modal
        isOpen={assignModalOpen}
        onClose={() => {
          setAssignModalOpen(false);
          setSelectedTemplateForAssign(null);
          setTargetTeacherId("");
        }}
        title="👤 تعيين الجدول الشاغر لمعلم مسجل"
        size="md"
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={() => {
                setAssignModalOpen(false);
                setSelectedTemplateForAssign(null);
                setTargetTeacherId("");
              }}
              className="px-4 py-2.5 text-sm text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleAssignTemplate}
              disabled={assigning || !targetTeacherId}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-sm rounded-xl shadow-sm disabled:opacity-50 flex items-center gap-2 transition-all cursor-pointer"
            >
              {assigning ? (
                <>
                  <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  <span>جاري التعيين...</span>
                </>
              ) : (
                <>
                  <span>✅</span>
                  <span>تأكيد التعيين</span>
                </>
              )}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {selectedTemplateForAssign && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 space-y-1">
              <p className="text-xs font-black text-blue-900">
                الجدول الشاغر المُراد تعيينه:
              </p>
              <p className="text-sm font-bold text-blue-800">
                {selectedTemplateForAssign.name}
              </p>
              <p className="text-xs text-blue-700 font-medium">
                {selectedTemplateForAssign.entries?.length || 0} حصة •{" "}
                {(selectedTemplateForAssign.subjects || [])
                  .map((s) => s.name)
                  .join("، ")}
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              اختر المعلم المسجل لتعيين الجدول إليه{" "}
              <span className="text-red-500">*</span>
            </label>
            <select
              value={targetTeacherId}
              onChange={(e) => setTargetTeacherId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold"
            >
              <option value="">-- اختر المعلم --</option>
              {teachers.map((t) => (
                <option key={t._id} value={t._id}>
                  👨‍🏫 {t.name}
                  {t.subjects?.length > 0
                    ? ` — ${t.subjects.map((s) => s.name).join("، ")}`
                    : ""}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1 font-medium">
              سيتم نقل جميع حصص الجدول الشاغر إلى حساب المعلم المختار في الأسبوع
              الحالي مع دمج مواده تلقائياً.
            </p>
          </div>
        </div>
      </Modal>

      {/* PDF Timetable Import Modal */}
      <PdfTimetableImportModal
        isOpen={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        weeks={weeks}
        currentWeek={selectedWeek}
        teachers={teachers}
        subjects={subjects}
        onImportSuccess={() => {
          fetchTemplates();
          fetchWeekData(selectedWeekId);
          if (selectedTeacherId) {
            fetchTeacherSchedule(selectedTeacherId, selectedWeekId);
          }
        }}
      />

      {/* Teacher Weekly Plan & Preparation Modal */}
      <TeacherWeeklyPlanModal
        isOpen={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        teacher={selectedTeacher}
        weeks={weeks}
        initialWeekId={selectedWeekId}
        subjects={subjects}
        settings={settings}
        onSaveSuccess={() => {
          if (selectedTeacherId) {
            fetchTeacherSchedule(selectedTeacherId, selectedWeekId);
          }
          fetchWeekData(selectedWeekId);
        }}
      />
    </div>
  );
}
