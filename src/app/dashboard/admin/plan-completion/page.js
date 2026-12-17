"use client";

import { useState, useEffect, useRef } from "react";
import { useToast } from "@/contexts/ToastContext";
import { schedulesService, weeksService } from "@/services/schedules.service";
import { subjectsService } from "@/services/subjects.service";
import { settingsService } from "@/services/settings.service";
import { notificationsService } from "@/services/notifications.service";
import Modal from "@/components/ui/Modal";
import TeacherWeeklyPlanModal from "@/components/schedule/TeacherWeeklyPlanModal";

export default function AdminPlanCompletionPage() {
  const toast = useToast();

  const [weeks, setWeeks] = useState([]);
  const [selectedWeekId, setSelectedWeekId] = useState("");
  const [completionData, setCompletionData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Teacher Plan Preview Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [selectedTeacherForPlan, setSelectedTeacherForPlan] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [settings, setSettings] = useState(null);

  // Single Reminder Modal
  const [singleModalOpen, setSingleModalOpen] = useState(false);
  const [selectedTeacherForReminder, setSelectedTeacherForReminder] =
    useState(null);
  const [reminderTitle, setReminderTitle] = useState("");
  const [reminderMessage, setReminderMessage] = useState("");
  const [sendingReminder, setSendingReminder] = useState(false);

  // Bulk Reminder Modal
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkTitle, setBulkTitle] = useState("");
  const [bulkMessage, setBulkMessage] = useState("");
  const [sendingBulk, setSendingBulk] = useState(false);

  const isInitialMount = useRef(true);

  useEffect(() => {
    const initData = async () => {
      try {
        setLoading(true);
        const [weeksRes, currWeekRes, subjectsRes, settingsRes] =
          await Promise.all([
            weeksService.getAll(),
            weeksService.getCurrent(),
            subjectsService.getAll({ isActive: true }),
            settingsService.get(),
          ]);
        const weeksList = weeksRes.data || [];
        setWeeks(weeksList);
        setSubjects(subjectsRes.data || []);
        setSettings(settingsRes.data || null);

        const activeWk = currWeekRes.data || weeksList[0];
        if (activeWk) {
          setSelectedWeekId(activeWk._id);
          try {
            const statsRes = await schedulesService.getCompletionStats(
              activeWk._id,
            );
            setCompletionData(statsRes.data || null);
          } catch (e) {
            console.error("Failed to load initial completion stats:", e);
          }
        }
      } catch (err) {
        toast.error("فشل تحميل البيانات الأساسية");
      } finally {
        setLoading(false);
      }
    };
    initData();
  }, []);

  const fetchStats = async (weekId = selectedWeekId) => {
    if (!weekId) return;
    try {
      setRefreshing(true);
      const res = await schedulesService.getCompletionStats(weekId);
      setCompletionData(res.data || null);
    } catch (err) {
      toast.error("فشل جلب إحصائيات إنجاز الخطط");
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (selectedWeekId) {
      fetchStats(selectedWeekId);
    }
  }, [selectedWeekId]);

  const handleOpenPlanModal = (teacher) => {
    setSelectedTeacherForPlan(teacher);
    setPlanModalOpen(true);
  };

  const handleOpenSingleReminder = (teacherItem) => {
    setSelectedTeacherForReminder(teacherItem);
    const weekLabel = completionData?.week?.label || "الأسبوع الحالي";
    setReminderTitle(
      "تنبيه: إكمال الخطة الأسبوعية للدروس (" + weekLabel + ")",
    );
    setReminderMessage(
      "الأستاذ الفاضل / " +
        teacherItem.teacher?.name +
        "، نود تذكيرك بضرورة استكمال بيانات الدروس المطلوبة للحصص المسندة إليك (" +
        teacherItem.missingSlotsCount +
        " حصة بحاجة لإكمال) في خطة " +
        weekLabel +
        ".",
    );
    setSingleModalOpen(true);
  };

  const handleSendSingleReminder = async (e) => {
    e.preventDefault();
    if (!selectedTeacherForReminder) return;

    setSendingReminder(true);
    try {
      await notificationsService.sendReminder({
        teacherId: selectedTeacherForReminder.teacher._id,
        weekId: selectedWeekId,
        title: reminderTitle,
        message: reminderMessage,
        type: "WARNING",
      });
      toast.success(
        "تم إرسال التنبيه إلى المعلم (" +
          selectedTeacherForReminder.teacher.name +
          ") بنجاح 🔔",
      );
      setSingleModalOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل إرسال التنبيه");
    } finally {
      setSendingReminder(false);
    }
  };

  const handleOpenBulkReminder = () => {
    const weekLabel = completionData?.week?.label || "الأسبوع الحالي";
    setBulkTitle(
      "تنبيه عاجل: إكمال الخطة الأسبوعية للدروس (" + weekLabel + ")",
    );
    setBulkMessage(
      "السادة المعلمين الأفاضل، يُرجى سرعة استكمال بيانات الدروس المطلوبة للحصص المتبقية في خطة " +
        weekLabel +
        " قبل نهاية دوام اليوم ليتسنى اعتمادها.",
    );
    setBulkModalOpen(true);
  };

  const handleSendBulkReminder = async (e) => {
    e.preventDefault();
    setSendingBulk(true);
    try {
      const res = await notificationsService.sendReminder({
        weekId: selectedWeekId,
        sendToAllIncomplete: true,
        title: bulkTitle,
        message: bulkMessage,
        type: "WARNING",
      });
      toast.success(
        res.message || "تم إرسال التنبيهات لجميع المعلمين المتأخرين بنجاح 🎉",
      );
      setBulkModalOpen(false);
    } catch (err) {
      toast.error(
        err.response?.data?.message || "فشل إرسال التنبيهات الجماعية",
      );
    } finally {
      setSendingBulk(false);
    }
  };

  // ── تطبيع إحصائيات الإنجاز ────────────────────────────────
  const normalizeText = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه");

  const NO_HOMEWORK_SUBJECTS = [
    "تربيه بدنيه",
    "التربيه البدنيه",
    "تربية بدنية",
    "التربية البدنية",
    "بدنية",
    "رياضة",
    "مهارات حياتية",
    "مهارات حياتيه",
  ].map(normalizeText);

  const hasExplicitFalse = (value) =>
    value === false || value === 0 || value === "false";

  const subjectRequiresHomework = (subject) => {
    if (!subject) return true;
    if (
      hasExplicitFalse(subject.requiresHomework) ||
      hasExplicitFalse(subject.homeworkRequired) ||
      hasExplicitFalse(subject.hasHomework)
    ) {
      return false;
    }
    const name = normalizeText(
      subject.name || subject.title || subject.subjectName,
    );
    return !NO_HOMEWORK_SUBJECTS.some((excluded) => name.includes(excluded));
  };

  const teacherRequiresHomework = (item) => {
    if (
      hasExplicitFalse(item.requiresHomework) ||
      hasExplicitFalse(item.homeworkRequired) ||
      hasExplicitFalse(item.teacher?.requiresHomework) ||
      hasExplicitFalse(item.teacher?.homeworkRequired)
    ) {
      return false;
    }

    const subjectsForTeacher = item.subjects || item.teacher?.subjects || [];
    if (subjectsForTeacher.length > 0) {
      return subjectsForTeacher.some(subjectRequiresHomework);
    }

    const subjectName = item.subject?.name || item.subjectName;
    return subjectName ? subjectRequiresHomework({ name: subjectName }) : true;
  };

  const toCount = (value) => {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : 0;
  };

  const normalizeTeacherItem = (item) => {
    const totalAssigned = toCount(item.totalAssigned ?? item.assignedSlotsCount);
    const hasClasses = totalAssigned > 0;
    const homeworkRequired = teacherRequiresHomework(item);

    const missingLessonCount = Math.min(
      toCount(item.missingLessonCount ?? item.missingLessons),
      totalAssigned,
    );

    const preparedLessonCount = Math.max(totalAssigned - missingLessonCount, 0);

    const rawMissingHomeworkCount = toCount(
      item.missingHomeworkCount ?? item.missingHomework,
    );
    const missingHomeworkCount = homeworkRequired
      ? Math.min(rawMissingHomeworkCount, totalAssigned)
      : 0;

    const completedCount =
      item.completedCount !== undefined
        ? toCount(item.completedCount)
        : preparedLessonCount;

    const completionRate = hasClasses
      ? item.completionRate !== undefined
        ? toCount(item.completionRate)
        : Math.round((completedCount / totalAssigned) * 100)
      : null;

    let status = item.status || "NO_CLASSES";
    if (hasClasses && !item.status) {
      if (completedCount === totalAssigned) {
        status = "COMPLETED";
      } else if (
        completedCount === 0 &&
        (rawMissingHomeworkCount === totalAssigned || !homeworkRequired)
      ) {
        status = "NOT_STARTED";
      } else {
        status = "PARTIAL";
      }
    }

    return {
      ...item,
      totalAssigned,
      hasClasses,
      homeworkRequired,
      missingLessonCount,
      missingHomeworkCount,
      effectiveMissingCount: missingLessonCount,
      completedCount,
      completionRate,
      status,
    };
  };

  const allTeachers = (completionData?.teachers || []).map(normalizeTeacherItem);
  const recalculatedSummary = allTeachers.reduce(
    (acc, item) => {
      if (!item.hasClasses) return acc;
      acc.totalTeachersWithClasses += 1;
      acc.totalMissingLessons += item.missingLessonCount;
      acc.totalMissingHomework += item.missingHomeworkCount;
      if (item.status === "COMPLETED") acc.fullyCompletedTeachers += 1;
      else acc.incompleteTeachers += 1;
      acc.totalAssigned += item.totalAssigned;
      acc.completedCount += item.completedCount;
      return acc;
    },
    {
      totalTeachersWithClasses: 0,
      fullyCompletedTeachers: 0,
      incompleteTeachers: 0,
      totalMissingLessons: 0,
      totalMissingHomework: 0,
      totalAssigned: 0,
      completedCount: 0,
    },
  );
  const summary = {
    ...recalculatedSummary,
    overallCompletionPercentage: recalculatedSummary.totalAssigned
      ? Math.round(
          (recalculatedSummary.completedCount /
            recalculatedSummary.totalAssigned) *
            100,
        )
      : 0,
  };

  const filteredTeachers = allTeachers.filter((item) => {
    if (statusFilter === "incomplete") {
      if (item.status !== "PARTIAL" && item.status !== "NOT_STARTED")
        return false;
    } else if (statusFilter === "completed") {
      if (item.status !== "COMPLETED") return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = item.teacher?.name?.toLowerCase().includes(q);
      const matchEmail = item.teacher?.email?.toLowerCase().includes(q);
      const matchPhone = item.teacher?.phone?.includes(q);
      const matchSubject = item.teacher?.subjects?.some((s) =>
        s.name?.toLowerCase().includes(q),
      );
      if (!matchName && !matchEmail && !matchPhone && !matchSubject)
        return false;
    }

    return true;
  });

  // ── Helpers للـ UI ───────────────────────────────────────
  const getStatusConfig = (status) => {
    switch (status) {
      case "COMPLETED":
        return {
          label: "مكتمل",
          icon: "✅",
          bg: "bg-emerald-50",
          text: "text-emerald-700",
          border: "border-emerald-200",
          ring: "ring-emerald-100",
          bar: "bg-emerald-500",
        };
      case "PARTIAL":
        return {
          label: "غير مكتمل",
          icon: "⚠️",
          bg: "bg-amber-50",
          text: "text-amber-700",
          border: "border-amber-200",
          ring: "ring-amber-100",
          bar: "bg-amber-500",
        };
      case "NOT_STARTED":
        return {
          label: "لم يبدأ",
          icon: "❌",
          bg: "bg-red-50",
          text: "text-red-700",
          border: "border-red-200",
          ring: "ring-red-100",
          bar: "bg-red-500",
        };
      default:
        return {
          label: "بدون حصص",
          icon: "—",
          bg: "bg-slate-50",
          text: "text-slate-500",
          border: "border-slate-200",
          ring: "ring-slate-100",
          bar: "bg-slate-300",
        };
    }
  };

  if (loading) {
    return <PlanCompletionSkeleton />;
  }

  const overallPct = summary.overallCompletionPercentage;
  const circumference = 2 * Math.PI * 18; // r=18
  const strokeDashoffset = circumference - (overallPct / 100) * circumference;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50/80 to-white">
      <div className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-full overflow-hidden">
        {/* ─── Page Header ───────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 bg-blue-50/80 text-blue-800 border border-blue-100 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500" />
              </span>
              نظام الرقابة والمتابعة الأسبوعية
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-[1.7rem] font-black text-slate-900 tracking-tight">
              متابعة إنجاز الخطط الأسبوعية
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm max-w-xl leading-relaxed">
              رصد الحصص غير المكتملة، مع مراعاة المواد التي لا تتطلب واجبات،
              وإرسال تنبيهات فورية لحسابات المعلمين.
            </p>
          </div>

          {summary.incompleteTeachers > 0 && (
            <button
              onClick={handleOpenBulkReminder}
              className="group relative w-full sm:w-auto inline-flex items-center justify-center gap-2.5 overflow-hidden bg-gradient-to-l from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 text-white font-bold px-5 py-3 rounded-2xl shadow-lg shadow-amber-500/20 hover:shadow-amber-500/30 transition-all duration-300 text-sm cursor-pointer shrink-0 hover:-translate-y-0.5 active:translate-y-0"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-500 group-hover:translate-x-full" />
              <span className="text-base">📢</span>
              <span>
                تنبيه جماعي للمتأخرين
                <span className="mr-1.5 inline-flex items-center justify-center min-w-[22px] h-[22px] rounded-full bg-white/20 text-[11px] font-black">
                  {summary.incompleteTeachers}
                </span>
              </span>
            </button>
          )}
        </div>

        {/* ─── Week Selector + Overall Progress ──────────────── */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="flex items-end gap-2.5 flex-1 min-w-0">
            <div className="flex-1 min-w-0">
              <label className="block text-[11px] font-bold text-slate-500 mb-1.5 tracking-wide">
                الأسبوع الدراسي للمتابعة
              </label>
              <select
                value={selectedWeekId}
                onChange={(e) => setSelectedWeekId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-bold bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400 focus:outline-none transition-all truncate"
              >
                {weeks.map((w) => (
                  <option key={w._id} value={w._id}>
                    📅 {w.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => fetchStats(selectedWeekId)}
              disabled={refreshing}
              className="p-2.5 text-slate-500 hover:text-blue-600 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-xl transition-all cursor-pointer disabled:opacity-50 shrink-0 active:scale-95"
              title="تحديث البيانات"
            >
              <svg
                className={`w-5 h-5 transition-transform ${refreshing ? "animate-spin text-blue-600" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </button>
          </div>

          {/* Overall Progress Ring */}
          <div className="flex items-center gap-4 bg-gradient-to-l from-slate-50 to-white border border-slate-200/80 px-5 py-3 rounded-2xl shrink-0">
            <div className="relative w-14 h-14 shrink-0">
              <svg className="w-14 h-14 -rotate-90" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="4"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke={
                    overallPct === 100
                      ? "#10b981"
                      : overallPct >= 70
                        ? "#3b82f6"
                        : overallPct >= 40
                          ? "#f59e0b"
                          : "#ef4444"
                  }
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-xs font-black text-slate-800 tabular-nums">
                  {overallPct}%
                </span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[11px] font-bold text-slate-400 block tracking-wide">
                نسبة إنجاز المدرسة
              </span>
              <span className="text-base font-black text-slate-900">
                {overallPct === 100 ? "مكتمل بالكامل ✨" : "قيد المتابعة"}
              </span>
            </div>
          </div>
        </div>

        {/* ─── KPI Cards ─────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Teachers with classes */}
          <div className="group relative bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-blue-200/60 transition-all duration-300 overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500 opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-500 tracking-wide">
                معلمون لديهم حصص
              </span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
              {summary.totalTeachersWithClasses}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 font-medium">
              إجمالي المعلمين المسند لهم جدول
            </p>
          </div>

          {/* Fully completed */}
          <div className="group relative bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-emerald-200/60 transition-all duration-300 overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-500 tracking-wide">
                مكتملو الخطة 100%
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-600 tabular-nums">
              {summary.fullyCompletedTeachers}
            </p>
            <p className="text-[11px] text-emerald-600/80 mt-1 font-semibold">
              أكملوا جميع الدروس والواجبات
            </p>
          </div>

          {/* Incomplete */}
          <div className="group relative bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-200/60 transition-all duration-300 overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-amber-500 opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-500 tracking-wide">
                متأخرون / غير مكتمل
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-amber-600 tabular-nums">
              {summary.incompleteTeachers}
            </p>
            <p className="text-[11px] text-amber-600/80 mt-1 font-semibold">
              معلمون بحاجة لتنبيه ومتابعة
            </p>
          </div>

          {/* Missing lessons */}
          <div className="group relative bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-red-200/60 transition-all duration-300 overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-red-500 opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-500 tracking-wide">
                الحصص الناقصة
              </span>
              <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-red-600 tabular-nums">
              {summary.totalMissingLessons}
            </p>
            <p className="text-[11px] text-red-600/80 mt-1 font-semibold">
              درس فارغ يحتاج تعبئة
            </p>
          </div>
        </div>

        {/* ─── Filter Tabs & Search ──────────────────────────── */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl overflow-x-auto no-scrollbar">
            {[
              { key: "all", label: `الكل (${allTeachers.length})`, active: "bg-white text-slate-900 shadow-sm" },
              { key: "incomplete", label: `⚠️ المتأخرون (${summary.incompleteTeachers})`, active: "bg-amber-500 text-white shadow-sm" },
              { key: "completed", label: `✅ المكتملون (${summary.fullyCompletedTeachers})`, active: "bg-emerald-600 text-white shadow-sm" },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer text-nowrap shrink-0 ${
                  statusFilter === tab.key
                    ? tab.active
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/60"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:max-w-[300px]">
            <svg
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم المعلم، المادة، الهاتف..."
              className="w-full pr-9 pl-9 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 focus:outline-none transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* ─── Teachers List ─────────────────────────────────── */}
        {filteredTeachers.length === 0 ? (
          <div className="bg-white rounded-2xl p-14 text-center border border-slate-200/80 shadow-sm">
            <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-emerald-50 flex items-center justify-center text-3xl">
              🎉
            </div>
            <h3 className="text-base font-bold text-slate-800">
              لا توجد سجلات تطابق الفلتر المختار
            </h3>
            <p className="text-xs text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
              جميع المعلمين قاموا بتعبئة خططهم أو لا توجد نتائج مطابقة للبحث
              الحالي.
            </p>
            {statusFilter !== "all" && (
              <button
                onClick={() => setStatusFilter("all")}
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 transition-colors"
              >
                عرض جميع المعلمين
                <span>←</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="block md:hidden space-y-3">
              {filteredTeachers.map((item) => {
                const isIncomplete =
                  item.hasClasses &&
                  (item.status === "PARTIAL" || item.status === "NOT_STARTED");
                const status = getStatusConfig(item.status);

                return (
                  <div
                    key={item.teacher._id}
                    className={`bg-white rounded-2xl border p-4 shadow-sm transition-all duration-300 hover:shadow-md space-y-3.5 ${status.border}`}
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-md shadow-blue-600/20">
                          {item.teacher.name?.charAt(0) || "م"}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-slate-900 text-sm leading-snug truncate">
                            {item.teacher.name}
                          </h4>
                          {item.teacher.phone ? (
                            <a
                              href={`tel:${item.teacher.phone}`}
                              className="text-[11px] text-blue-600 font-mono hover:underline inline-flex items-center gap-1 mt-0.5"
                            >
                              📞 {item.teacher.phone}
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-400 block mt-0.5">
                              بدون هاتف
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 ${status.bg} ${status.text} border ${status.border} px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0`}
                      >
                        <span>{status.icon}</span>
                        <span>{status.label}</span>
                      </span>
                    </div>

                    {/* Subjects */}
                    {item.teacher.subjects?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.teacher.subjects.map((s) => (
                          <span
                            key={s._id || s}
                            className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white shadow-sm"
                            style={{ backgroundColor: s.color || "#2563eb" }}
                          >
                            {s.name}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Progress */}
                    <div className="bg-slate-50/80 border border-slate-100 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-700">
                          {item.hasClasses
                            ? `الإنجاز: ${item.completionRate}%`
                            : "لا توجد حصص مسندة"}
                        </span>
                        <span className="text-slate-400 font-semibold text-[11px] tabular-nums">
                          {item.hasClasses
                            ? `${item.completedCount} من ${item.totalAssigned}`
                            : "—"}
                        </span>
                      </div>
                      {item.hasClasses && (
                        <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ease-out ${status.bar}`}
                            style={{ width: `${item.completionRate || 0}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Missing indicators */}
                    {isIncomplete && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.missingLessonCount > 0 && (
                          <span className="bg-red-50 text-red-700 border border-red-100 px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1">
                            📖 {item.missingLessonCount} درس فارغ
                          </span>
                        )}
                        {item.missingHomeworkCount > 0 && (
                          <span className="bg-purple-50 text-purple-700 border border-purple-100 px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1">
                            📝 {item.missingHomeworkCount} واجب فارغ
                          </span>
                        )}
                        {!item.homeworkRequired && item.missingLessonCount > 0 && (
                          <span className="text-[10px] text-slate-400 font-medium">
                            الواجب غير مطلوب للمادة
                          </span>
                        )}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenPlanModal(item.teacher)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 px-3 rounded-xl shadow-sm transition-all text-xs cursor-pointer active:scale-[0.98]"
                      >
                        👁️ استعراض الخطة
                      </button>

                      {isIncomplete && (
                        <button
                          type="button"
                          onClick={() => handleOpenSingleReminder(item)}
                          className="inline-flex items-center justify-center gap-1 bg-amber-500 hover:bg-amber-600 text-white font-bold py-2.5 px-4 rounded-xl shadow-sm transition-all text-xs cursor-pointer active:scale-[0.98]"
                        >
                          🔔 تنبيه
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-800 text-white text-xs sticky top-0 z-10">
                      <th className="px-4 py-3.5 font-bold text-right">المعلم</th>
                      <th className="px-3 py-3.5 font-bold text-right">المادة</th>
                      <th className="px-3 py-3.5 text-center font-bold">الحصص</th>
                      <th className="px-4 py-3.5 font-bold text-right min-w-[150px]">
                        نسبة الإنجاز
                      </th>
                      <th className="px-3 py-3.5 text-center font-bold">الحالة</th>
                      <th className="px-3 py-3.5 font-bold text-right">النواقص</th>
                      <th className="px-4 py-3.5 text-center font-bold">الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTeachers.map((item) => {
                      const isIncomplete =
                        item.hasClasses &&
                        (item.status === "PARTIAL" ||
                          item.status === "NOT_STARTED");
                      const status = getStatusConfig(item.status);

                      return (
                        <tr
                          key={item.teacher._id}
                          className="group hover:bg-blue-50/40 transition-colors duration-150"
                        >
                          {/* Teacher */}
                          <td className="px-4 py-3.5 align-middle">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm">
                                {item.teacher.name?.charAt(0) || "م"}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 leading-tight">
                                  {item.teacher.name}
                                </p>
                                {item.teacher.phone && (
                                  <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                                    📞 {item.teacher.phone}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Subjects */}
                          <td className="px-3 py-3.5 align-middle">
                            <div className="flex flex-wrap gap-1">
                              {item.teacher.subjects?.map((s) => (
                                <span
                                  key={s._id || s}
                                  className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white shadow-sm"
                                  style={{
                                    backgroundColor: s.color || "#2563eb",
                                  }}
                                >
                                  {s.name}
                                </span>
                              ))}
                              {(!item.teacher.subjects ||
                                item.teacher.subjects.length === 0) && (
                                <span className="text-slate-300 text-xs">—</span>
                              )}
                            </div>
                          </td>

                          {/* Assigned count */}
                          <td className="px-3 py-3.5 text-center align-middle">
                            <span className="inline-flex items-center justify-center min-w-[52px] bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums">
                              {item.totalAssigned}
                            </span>
                          </td>

                          {/* Progress */}
                          <td className="px-4 py-3.5 align-middle">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span
                                  className={
                                    !item.hasClasses
                                      ? "text-slate-300"
                                      : item.completionRate === 100
                                        ? "text-emerald-600"
                                        : item.completionRate > 50
                                          ? "text-amber-600"
                                          : "text-red-600"
                                  }
                                >
                                  {item.hasClasses
                                    ? `${item.completionRate}%`
                                    : "—"}
                                </span>
                                <span className="text-slate-400 text-[10px] tabular-nums">
                                  {item.hasClasses
                                    ? `${item.completedCount}/${item.totalAssigned}`
                                    : "لا حصص"}
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-700 ease-out ${status.bar}`}
                                  style={{
                                    width: `${item.completionRate || 0}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Status */}
                          <td className="px-3 py-3.5 text-center align-middle">
                            <span
                              className={`inline-flex items-center gap-1 ${status.bg} ${status.text} border ${status.border} px-2.5 py-1 rounded-full text-[11px] font-bold`}
                            >
                              <span>{status.icon}</span>
                              <span className="text-nowrap">{status.label}</span>
                            </span>
                          </td>

                          {/* Missing */}
                          <td className="px-3 py-3.5 align-middle">
                            {!item.hasClasses ? (
                              <span className="text-slate-300 text-xs font-medium">
                                —
                              </span>
                            ) : isIncomplete ? (
                              <div className="flex flex-wrap items-center gap-1">
                                {item.missingLessonCount > 0 && (
                                  <span className="bg-red-50 text-red-700 border border-red-100 px-1.5 py-0.5 rounded-md font-bold text-[10px]">
                                    {item.missingLessonCount} درس
                                  </span>
                                )}
                                {item.missingHomeworkCount > 0 && (
                                  <span className="bg-purple-50 text-purple-700 border border-purple-100 px-1.5 py-0.5 rounded-md font-bold text-[10px]">
                                    {item.missingHomeworkCount} واجب
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-emerald-600 text-xs font-bold">
                                لا نواقص ✓
                              </span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="px-4 py-3.5 text-center align-middle">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenPlanModal(item.teacher)}
                                className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white font-bold px-3 py-1.5 rounded-xl shadow-sm transition-all text-xs cursor-pointer hover:-translate-y-0.5 active:translate-y-0"
                                title="استعراض خطة المعلم"
                              >
                                👁️ استعراض
                              </button>

                              {isIncomplete && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenSingleReminder(item)}
                                  className="inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-600 text-white font-bold px-3 py-1.5 rounded-xl shadow-sm transition-all text-xs cursor-pointer hover:-translate-y-0.5 active:translate-y-0"
                                  title="إرسال تنبيه"
                                >
                                  🔔 تنبيه
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ─── Single Reminder Modal ─────────────────────────── */}
        <Modal
          isOpen={singleModalOpen}
          onClose={() => setSingleModalOpen(false)}
          title={
            "إرسال تنبيه للمعلم: " +
            (selectedTeacherForReminder?.teacher?.name || "")
          }
          size="md"
          footer={
            <div className="flex items-center justify-end gap-2 w-full">
              <button
                type="button"
                onClick={() => setSingleModalOpen(false)}
                disabled={sendingReminder}
                className="px-4 py-2 text-sm text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSendSingleReminder}
                disabled={sendingReminder}
                className="px-5 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm disabled:opacity-60 flex items-center gap-2 cursor-pointer transition-all"
              >
                {sendingReminder ? "جاري الإرسال..." : "إرسال التنبيه الآن 🔔"}
              </button>
            </div>
          }
        >
          <form onSubmit={handleSendSingleReminder} className="space-y-4">
            <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-100 text-xs text-amber-900 font-medium leading-relaxed">
              💡 سيصل هذا الإشعار فوراً إلى حساب المعلم وبوابته الرسمية.
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                عنوان التنبيه <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={reminderTitle}
                onChange={(e) => setReminderTitle(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 focus:outline-none font-bold transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                نص ورسالة التنبيه <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={4}
                value={reminderMessage}
                onChange={(e) => setReminderMessage(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 focus:outline-none font-medium leading-relaxed transition-all resize-none"
              />
            </div>
          </form>
        </Modal>

        {/* ─── Bulk Reminder Modal ───────────────────────────── */}
        <Modal
          isOpen={bulkModalOpen}
          onClose={() => setBulkModalOpen(false)}
          title="📢 إرسال تنبيه جماعي لجميع المعلمين المتأخرين"
          size="md"
          footer={
            <div className="flex items-center justify-end gap-2 w-full">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                disabled={sendingBulk}
                className="px-4 py-2 text-sm text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSendBulkReminder}
                disabled={sendingBulk}
                className="px-5 py-2 text-sm font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-sm disabled:opacity-60 flex items-center gap-2 cursor-pointer transition-all"
              >
                {sendingBulk ? "جاري الإرسال الجماعي..." : "إرسال للجميع الآن 📢"}
              </button>
            </div>
          }
        >
          <form onSubmit={handleSendBulkReminder} className="space-y-4">
            <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-100 text-xs text-amber-900 font-medium leading-relaxed">
              ⚠️ سيتم إرسال هذا التنبيه آلياً إلى جميع المعلمين الذين لديهم حصص
              ناقصة (
              <strong className="font-black">
                {summary.incompleteTeachers} معلم
              </strong>
              ) في خطة هذا الأسبوع.
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                عنوان التنبيه الجماعي <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={bulkTitle}
                onChange={(e) => setBulkTitle(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-amber-400 focus:outline-none font-bold transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                نص التنبيه <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={4}
                value={bulkMessage}
                onChange={(e) => setBulkMessage(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-amber-400 focus:outline-none font-medium leading-relaxed transition-all resize-none"
              />
            </div>
          </form>
        </Modal>

        {/* Teacher Plan Modal */}
        <TeacherWeeklyPlanModal
          isOpen={planModalOpen}
          onClose={() => setPlanModalOpen(false)}
          teacher={selectedTeacherForPlan}
          initialWeekId={selectedWeekId}
          weeks={weeks}
          settings={settings}
          subjects={subjects}
          onSaveSuccess={() => fetchStats(selectedWeekId)}
        />
      </div>
    </div>
  );
}

function PlanCompletionSkeleton() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50/80 to-white">
      <div className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-full overflow-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="h-5 w-44 bg-slate-200 rounded-full animate-pulse" />
            <div className="h-8 w-72 sm:w-80 bg-slate-200 rounded-xl animate-pulse" />
            <div className="h-4 w-80 max-w-full bg-slate-100 rounded-lg animate-pulse" />
          </div>
          <div className="h-11 w-48 bg-slate-200 rounded-2xl animate-pulse" />
        </div>

        {/* Week Selector */}
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="h-11 w-full sm:w-72 bg-slate-100 rounded-xl animate-pulse" />
          <div className="h-14 w-full sm:w-52 bg-slate-100 rounded-2xl animate-pulse" />
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-24 bg-slate-200 rounded animate-pulse" />
                <div className="w-9 h-9 rounded-xl bg-slate-100 animate-pulse" />
              </div>
              <div className="h-8 w-14 bg-slate-200 rounded-lg animate-pulse" />
              <div className="h-3 w-28 bg-slate-100 rounded animate-pulse" />
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm">
          <div className="h-10 w-full sm:w-72 bg-slate-100 rounded-xl animate-pulse" />
          <div className="h-10 w-full sm:w-56 bg-slate-100 rounded-xl animate-pulse" />
        </div>

        {/* Table skeleton */}
        <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden p-4 space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 py-3 border-b border-slate-50"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-slate-200 animate-pulse" />
                <div className="space-y-1.5">
                  <div className="h-4 w-28 bg-slate-200 rounded animate-pulse" />
                  <div className="h-3 w-20 bg-slate-100 rounded animate-pulse" />
                </div>
              </div>
              <div className="h-4 w-20 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-12 bg-slate-100 rounded animate-pulse" />
              <div className="h-2 w-28 bg-slate-100 rounded-full animate-pulse" />
              <div className="h-6 w-16 bg-slate-200 rounded-full animate-pulse" />
              <div className="h-8 w-24 bg-slate-200 rounded-xl animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}