"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Calendar,
  RefreshCw,
  Sparkles,
  CalendarRange,
  ClipboardCheck,
  School,
  ChevronLeft,
  ChevronRight,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Zap,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { PERMISSIONS, WORK_DAYS } from "@/constants";
import { getLogoUrl } from "@/lib/utils";
import { usersService } from "@/services/users.service";
import { subjectsService } from "@/services/subjects.service";
import { weeksService, schedulesService } from "@/services/schedules.service";
import { settingsService, auditLogsService } from "@/services/settings.service";
import { feedbackService } from "@/services/feedback.service";
import { notificationsService } from "@/services/notifications.service";
import TeacherWeeklyPlanModal from "@/components/schedule/TeacherWeeklyPlanModal";
import DashboardStatsGrid from "@/components/admin/dashboard/DashboardStatsGrid";
import CompletionCommandPanel from "@/components/admin/dashboard/CompletionCommandPanel";
import ScheduleAnalyticsPanel from "@/components/admin/dashboard/ScheduleAnalyticsPanel";
import QuickActionsAndHealth from "@/components/admin/dashboard/QuickActionsAndHealth";
import RecentActivityFeed from "@/components/admin/dashboard/RecentActivityFeed";
import QuickReminderModal from "@/components/admin/dashboard/QuickReminderModal";
import { withSectionPath } from "@/lib/sections";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "صباح الخير";
  if (hour < 17) return "طاب يومك";
  return "مساء الخير";
}

function formatWeekRange(week) {
  if (!week?.startDate || !week?.endDate) return "";
  const opts = { month: "short", day: "numeric" };
  const start = new Date(week.startDate).toLocaleDateString("ar-SA", opts);
  const end = new Date(week.endDate).toLocaleDateString("ar-SA", opts);
  return `${start} — ${end}`;
}

export default function AdminDashboardPage() {
  const { user, isAdmin, hasPermission } = useAuth();
  const toast = useToast();

  // Core metadata
  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [weeks, setWeeks] = useState([]);
  const [settings, setSettings] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);
  const [recentFeedback, setRecentFeedback] = useState([]);
  const [pendingFeedbackCount, setPendingFeedbackCount] = useState(0);

  // Selected week & week-scoped analytics
  const [selectedWeekId, setSelectedWeekId] = useState("");
  const [weekSchedules, setWeekSchedules] = useState([]);
  const [completionData, setCompletionData] = useState(null);

  // UI states
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);

  // Modals state
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [selectedTeacherForPlan, setSelectedTeacherForPlan] = useState(null);
  const [reminderModal, setReminderModal] = useState({
    open: false,
    mode: "single",
    teacherItem: null,
  });

  const lastFetchedWeekRef = useRef("");
  const selectedWeekIdRef = useRef("");
  const lastUpdatedTsRef = useRef(0);
  const hasAuditAccess = isAdmin() || hasPermission(PERMISSIONS.AUDIT_VIEW);

  const fetchWeekData = useCallback(async (weekId) => {
    if (!weekId) {
      setWeekSchedules([]);
      setCompletionData(null);
      return;
    }

    lastFetchedWeekRef.current = weekId;

    const [schedResult, completionResult] = await Promise.allSettled([
      schedulesService.getByWeek(weekId),
      schedulesService.getCompletionStats(weekId),
    ]);

    if (schedResult.status === "fulfilled") {
      setWeekSchedules(schedResult.value?.data?.schedules || []);
    }
    if (completionResult.status === "fulfilled") {
      setCompletionData(completionResult.value?.data || null);
    }
  }, []);

  const fetchAllDashboardData = useCallback(
    async ({ overrideWeekId = "", silent = false } = {}) => {
      try {
        const [
          teachersRes,
          subjectsRes,
          weeksRes,
          currentWeekRes,
          settingsRes,
          logsRes,
          feedbackRes,
        ] = await Promise.allSettled([
          usersService.getTeachers(),
          subjectsService.getAll({ isActive: true }),
          weeksService.getAll(),
          weeksService.getCurrent(),
          settingsService.get(),
          hasAuditAccess
            ? auditLogsService.getAll({ limit: 8 })
            : Promise.resolve({ data: [] }),
          isAdmin()
            ? feedbackService.getAll({ limit: 4 })
            : Promise.resolve({ data: [], summary: {} }),
        ]);

        const weeksList =
          weeksRes.status === "fulfilled" ? weeksRes.value?.data || [] : [];
        const currWk =
          currentWeekRes.status === "fulfilled"
            ? currentWeekRes.value?.data
            : null;

        if (teachersRes.status === "fulfilled") {
          setTeachers(teachersRes.value?.data || []);
        }
        if (subjectsRes.status === "fulfilled") {
          setSubjects(subjectsRes.value?.data || []);
        }
        setWeeks(weeksList);

        if (settingsRes.status === "fulfilled") {
          setSettings(settingsRes.value?.data || null);
        }
        if (logsRes.status === "fulfilled") {
          setRecentLogs(logsRes.value?.data || []);
        }
        if (feedbackRes.status === "fulfilled") {
          const fbPayload = feedbackRes.value;
          setRecentFeedback(
            Array.isArray(fbPayload?.data) ? fbPayload.data : [],
          );
          const pending =
            (fbPayload?.summary?.PENDING || 0) +
            (fbPayload?.summary?.IN_REVIEW || 0);
          setPendingFeedbackCount(pending);
        }

        const targetWeekId =
          overrideWeekId || currWk?._id || weeksList[0]?._id || "";
        if (targetWeekId) {
          setSelectedWeekId(targetWeekId);
          selectedWeekIdRef.current = targetWeekId;
          await fetchWeekData(targetWeekId);
        }

        const now = new Date();
        lastUpdatedTsRef.current = now.getTime();
        setLastUpdated(now);
      } catch (err) {
        console.error("Dashboard load error:", err);
        if (!silent) {
          toast.error("حدث خطأ أثناء تحميل بيانات لوحة التحكم");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchWeekData, hasAuditAccess, isAdmin, toast],
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        fetchAllDashboardData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAllDashboardData]);

  // Auto-refresh every 30s + when tab becomes visible
  useEffect(() => {
    if (!autoRefresh) return;

    const triggerSilentRefresh = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
      fetchAllDashboardData({
        overrideWeekId: selectedWeekIdRef.current,
        silent: true,
      });
    };

    const intervalId = window.setInterval(triggerSilentRefresh, 30000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        const elapsed = Date.now() - lastUpdatedTsRef.current;
        if (elapsed > 15000) {
          triggerSilentRefresh();
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
    };
  }, [autoRefresh, fetchAllDashboardData]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    fetchAllDashboardData({ overrideWeekId: selectedWeekId });
  };

  const handleWeekChange = async (newWeekId) => {
    setSelectedWeekId(newWeekId);
    selectedWeekIdRef.current = newWeekId;
    if (!newWeekId || lastFetchedWeekRef.current === newWeekId) return;
    setRefreshing(true);
    try {
      await fetchWeekData(newWeekId);
      const now = new Date();
      lastUpdatedTsRef.current = now.getTime();
      setLastUpdated(now);
    } finally {
      setRefreshing(false);
    }
  };

  // Week navigation helpers
  const currentWeekIndex = useMemo(
    () => weeks.findIndex((w) => w._id === selectedWeekId),
    [weeks, selectedWeekId],
  );

  const goToPrevWeek = () => {
    if (currentWeekIndex > 0) {
      handleWeekChange(weeks[currentWeekIndex - 1]._id);
    }
  };

  const goToNextWeek = () => {
    if (currentWeekIndex < weeks.length - 1) {
      handleWeekChange(weeks[currentWeekIndex + 1]._id);
    }
  };

  const selectedWeek = useMemo(
    () => weeks.find((w) => w._id === selectedWeekId) || weeks[0] || null,
    [weeks, selectedWeekId],
  );

  const effectiveDays = useMemo(() => {
    if (selectedWeek?.activeDays?.length > 0) return selectedWeek.activeDays;
    if (settings?.workDays?.length > 0) return settings.workDays;
    return WORK_DAYS;
  }, [selectedWeek, settings]);

  const periodsCount = settings?.periodsCount || 6;

  const activeSchedules = useMemo(
    () =>
      weekSchedules.filter(
        (s) =>
          effectiveDays.includes(s.day) &&
          Number(s.period) >= 1 &&
          Number(s.period) <= periodsCount,
      ),
    [weekSchedules, effectiveDays, periodsCount],
  );

  const teacherBreakdown = useMemo(() => {
    let realCount = 0;
    let vacantCount = 0;
    teachers.forEach((t) => {
      if (t.email?.startsWith("slot_")) vacantCount += 1;
      else realCount += 1;
    });
    return { realCount, vacantCount };
  }, [teachers]);

  const stats = useMemo(() => {
    const uniqueClasses = new Set(
      activeSchedules.map((s) => (s.className || "").trim()).filter(Boolean),
    );
    return {
      teachersCount: teacherBreakdown.realCount,
      vacantSlotsCount: teacherBreakdown.vacantCount,
      subjectsCount: subjects.length,
      weeksCount: weeks.length,
      schedulesCount: activeSchedules.length,
      classesCount: uniqueClasses.size,
    };
  }, [teacherBreakdown, subjects.length, weeks.length, activeSchedules]);

  const dayStats = useMemo(() => {
    const map = {};
    effectiveDays.forEach((d) => {
      map[d] = { day: d, total: 0, prepared: 0 };
    });

    activeSchedules.forEach((s) => {
      if (!map[s.day]) return;
      map[s.day].total += 1;
      if (s.lessonTitle && s.lessonTitle.trim().length > 0) {
        map[s.day].prepared += 1;
      }
    });

    return effectiveDays.map((d) => map[d]);
  }, [effectiveDays, activeSchedules]);

  const subjectStats = useMemo(() => {
    const map = {};
    activeSchedules.forEach((s) => {
      const subId = s.subject?._id || s.subject || "unknown";
      const subName = s.subject?.name || "مادة غير محددة";
      const subColor = s.subject?.color || "#3b82f6";
      if (!map[subId]) {
        map[subId] = {
          id: subId,
          name: subName,
          color: subColor,
          total: 0,
          prepared: 0,
        };
      }
      map[subId].total += 1;
      if (s.lessonTitle && s.lessonTitle.trim().length > 0) {
        map[subId].prepared += 1;
      }
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [activeSchedules]);

  const schoolLogoUrl = useMemo(
    () => getLogoUrl(settings?.logo),
    [settings?.logo],
  );

  const readinessChecks = useMemo(
    () => [
      {
        id: "school",
        label: "اسم وشعار المدرسة",
        done: Boolean(settings?.schoolName && settings?.logo),
        href: "/dashboard/admin/settings",
      },
      {
        id: "subjects",
        label: "إضافة المواد الدراسية",
        done: subjects.length > 0,
        href: "/dashboard/admin/subjects",
      },
      {
        id: "weeks",
        label: "تحديد الأسابيع الدراسية",
        done: weeks.length > 0,
        href: "/dashboard/admin/schedules",
      },
      {
        id: "schedules",
        label: "توزيع حصص الأسبوع الحالي",
        done: activeSchedules.length > 0,
        href: "/dashboard/admin/schedules",
      },
    ],
    [
      settings?.schoolName,
      settings?.logo,
      subjects.length,
      weeks.length,
      activeSchedules.length,
    ],
  );

  const handleSendReminder = async ({ title, message }) => {
    try {
      if (reminderModal.mode === "bulk") {
        const res = await notificationsService.sendReminder({
          weekId: selectedWeekId,
          sendToAllIncomplete: true,
          title,
          message,
          type: "WARNING",
        });
        toast.success(
          res.message || "تم إرسال التنبيهات لجميع المعلمين المتأخرين بنجاح",
        );
      } else if (reminderModal.teacherItem?.teacher?._id) {
        await notificationsService.sendReminder({
          teacherId: reminderModal.teacherItem.teacher._id,
          weekId: selectedWeekId,
          title,
          message,
          type: "WARNING",
        });
        toast.success(
          `تم إرسال التنبيه إلى ${reminderModal.teacherItem.teacher.name} بنجاح`,
        );
      }
      setReminderModal({ open: false, mode: "single", teacherItem: null });
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل إرسال التنبيه");
    }
  };

  const normalizedCompletionSummary = useMemo(() => {
    const rawTeachers = completionData?.teachers || [];
    const realWithClasses = rawTeachers.filter(
      (item) =>
        !item.teacher?.email?.startsWith("slot_") && item.totalAssigned > 0,
    );

    if (realWithClasses.length === 0) {
      return (
        completionData?.summary || {
          overallCompletionPercentage: 0,
          fullyCompletedTeachers: 0,
          incompleteTeachers: 0,
          totalMissingLessons: 0,
        }
      );
    }

    let completedTeachers = 0;
    let incompleteTeachers = 0;
    let totalMissingLessons = 0;
    let totalAssigned = 0;
    let totalCompleted = 0;

    realWithClasses.forEach((item) => {
      if (item.status === "COMPLETED") completedTeachers += 1;
      else incompleteTeachers += 1;
      totalMissingLessons += item.missingLessonCount || 0;
      totalAssigned += item.totalAssigned || 0;
      totalCompleted += item.completedCount || 0;
    });

    return {
      totalTeachersWithClasses: realWithClasses.length,
      fullyCompletedTeachers: completedTeachers,
      incompleteTeachers,
      totalMissingLessons,
      overallCompletionPercentage: totalAssigned
        ? Math.round((totalCompleted / totalAssigned) * 100)
        : 0,
    };
  }, [completionData]);

  const incompleteTeachersCount =
    normalizedCompletionSummary.incompleteTeachers ?? 0;

  const overallPct = normalizedCompletionSummary.overallCompletionPercentage || 0;

  // ── Smart Insight ──────────────────────────────────────────
  const insight = useMemo(() => {
    if (loading) return null;
    if (overallPct === 100) {
      return {
        type: "success",
        icon: CheckCircle2,
        title: "ممتاز! جميع الخطط مكتملة",
        desc: "كل المعلمين أنهوا تعبئة خططهم لهذا الأسبوع.",
        color: "from-emerald-500/20 to-emerald-600/10 border-emerald-400/30 text-emerald-100",
      };
    }
    if (incompleteTeachersCount > 0 && overallPct < 40) {
      return {
        type: "danger",
        icon: AlertTriangle,
        title: `تنبيه: ${incompleteTeachersCount} معلم متأخر`,
        desc: `نسبة الإنجاز منخفضة (${overallPct}%). يُفضل إرسال تنبيه جماعي.`,
        color: "from-red-500/20 to-red-600/10 border-red-400/30 text-red-100",
      };
    }
    if (incompleteTeachersCount > 0) {
      return {
        type: "warning",
        icon: Zap,
        title: `${incompleteTeachersCount} معلم بحاجة للمتابعة`,
        desc: `نسبة الإنجاز الحالية ${overallPct}%. يمكن إرسال تنبيهات فردية أو جماعية.`,
        color: "from-amber-500/20 to-amber-600/10 border-amber-400/30 text-amber-100",
      };
    }
    return {
      type: "info",
      icon: Activity,
      title: "النظام جاهز للمتابعة",
      desc: "لا توجد نواقص حرجة حاليًا.",
      color: "from-blue-500/20 to-blue-600/10 border-blue-400/30 text-blue-100",
    };
  }, [loading, overallPct, incompleteTeachersCount]);

  // Progress ring calculations
  const circumference = 2 * Math.PI * 20;
  const strokeDashoffset = circumference - (overallPct / 100) * circumference;

  // ── Header ─────────────────────────────────────────────────
  const renderHeaderAdmin = () => {
    if (loading) {
      return (
        <header className="relative rounded-3xl bg-linear-to-bl from-slate-900 via-blue-950 to-indigo-950 text-white p-5 sm:p-6 shadow-2xl overflow-hidden border border-slate-800/80">
          <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-blue-500/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 right-12 w-64 h-64 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-4 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <div className="h-6 w-40 rounded-full bg-white/10 animate-pulse" />
                <div className="h-6 w-28 rounded-full bg-white/10 animate-pulse" />
              </div>
              <div className="flex items-center gap-4">
                <div className="hidden sm:block w-14 h-14 rounded-2xl bg-white/10 animate-pulse" />
                <div className="space-y-2">
                  <div className="h-7 w-64 rounded-lg bg-white/10 animate-pulse" />
                  <div className="h-4 w-80 rounded-lg bg-white/5 animate-pulse" />
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-3">
              <div className="h-14 w-56 rounded-2xl bg-white/10 animate-pulse" />
              <div className="flex gap-2">
                <div className="h-10 w-28 rounded-xl bg-white/10 animate-pulse" />
                <div className="h-10 w-28 rounded-xl bg-white/10 animate-pulse" />
              </div>
            </div>
          </div>
        </header>
      );
    }

    return (
      <header className="relative rounded-3xl bg-linear-to-bl from-slate-900 via-blue-950 to-indigo-950 text-white p-5 sm:p-6 shadow-2xl overflow-hidden border border-slate-800/80">
        {/* Ambient glow */}
        <div className="absolute -top-32 -left-32 w-80 h-80 rounded-full bg-blue-500/25 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-28 right-8 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-violet-600/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-5">
          {/* Top row: Identity + Controls */}
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            {/* Left: Greeting & School */}
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 bg-white/10 backdrop-blur-md border border-white/15 px-3 py-1 rounded-full text-xs font-bold text-blue-100">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  مركز القيادة والإدارة المدرسية
                </span>
                {settings?.schoolName && (
                  <span className="inline-flex items-center gap-1.5 bg-blue-500/20 border border-blue-400/25 px-3 py-1 rounded-full text-xs font-bold text-blue-100">
                    <School className="w-3.5 h-3.5" />
                    {settings.schoolName}
                  </span>
                )}
                {autoRefresh && (
                  <span className="inline-flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-400/25 px-2.5 py-1 rounded-full text-[10px] font-bold text-emerald-200">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    </span>
                    مباشر
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                {schoolLogoUrl && (
                  <div className="hidden sm:flex w-14 h-14 rounded-2xl bg-white p-1.5 shadow-xl shadow-black/20 shrink-0 items-center justify-center overflow-hidden ring-2 ring-white/20">
                    <Image
                      src={schoolLogoUrl}
                      alt={settings?.schoolName || "شعار المدرسة"}
                      width={48}
                      height={48}
                      unoptimized
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}
                <div>
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                    {getGreeting()}، {user?.name || "مدير النظام"}
                  </h1>
                  <p className="text-blue-200/90 text-xs sm:text-sm mt-1 leading-relaxed">
                    نظرة شاملة على جاهزية الجداول، نسب التحضير، وحركة النظام لحظة
                    بلحظة.
                  </p>
                </div>
              </div>

              {/* Active Days */}
              {selectedWeek && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] font-bold text-blue-300/80 ml-1">
                    أيام العمل:
                  </span>
                  {effectiveDays.map((day) => (
                    <span
                      key={day}
                      className="px-2 py-0.5 rounded-md bg-white/10 border border-white/10 text-[11px] font-bold text-white/90"
                    >
                      {day}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Week Switcher + CTAs + Progress Ring */}
            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
              {/* Progress Ring + Week Box */}
              <div className="flex items-center gap-3">
                {/* Mini Progress Ring */}
                <div className="relative w-14 h-14 shrink-0">
                  <svg className="w-14 h-14 -rotate-90" viewBox="0 0 44 44">
                    <circle
                      cx="22"
                      cy="22"
                      r="20"
                      fill="none"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="22"
                      cy="22"
                      r="20"
                      fill="none"
                      stroke={
                        overallPct === 100
                          ? "#34d399"
                          : overallPct >= 70
                            ? "#60a5fa"
                            : overallPct >= 40
                              ? "#fbbf24"
                              : "#f87171"
                      }
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-1000 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-[11px] font-black tabular-nums">
                      {overallPct}%
                    </span>
                  </div>
                </div>

                {/* Week Selector with Nav */}
                <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-1.5">
                  <button
                    type="button"
                    onClick={goToPrevWeek}
                    disabled={currentWeekIndex <= 0}
                    className="p-1.5 rounded-xl hover:bg-white/15 text-white/80 hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    title="الأسبوع السابق"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="min-w-35 text-center">
                    <select
                      aria-label="اختيار الأسبوع الدراسي"
                      value={selectedWeekId}
                      onChange={(e) => handleWeekChange(e.target.value)}
                      disabled={loading || weeks.length === 0}
                      className="w-full bg-transparent text-white text-xs sm:text-sm font-bold focus:outline-none cursor-pointer text-center [&>option]:text-slate-900"
                    >
                      {weeks.length === 0 ? (
                        <option value="">لا توجد أسابيع</option>
                      ) : (
                        weeks.map((w) => (
                          <option key={w._id} value={w._id}>
                            {w.label}
                          </option>
                        ))
                      )}
                    </select>
                    {selectedWeek && (
                      <span className="block text-[10px] text-blue-200/70 font-medium mt-0.5">
                        {formatWeekRange(selectedWeek)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={goToNextWeek}
                    disabled={currentWeekIndex >= weeks.length - 1}
                    className="p-1.5 rounded-xl hover:bg-white/15 text-white/80 hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    title="الأسبوع التالي"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    disabled={refreshing}
                    title="تحديث البيانات"
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer disabled:opacity-50 mr-1"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
                    />
                  </button>
                </div>
              </div>

              {/* Action CTAs */}
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={withSectionPath("/dashboard/admin/schedules")}
                  className="group inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-blue-50 text-xs font-black shadow-lg shadow-black/10 transition-all hover:-translate-y-0.5"
                >
                  <CalendarRange className="w-4 h-4 text-blue-700 group-hover:scale-110 transition-transform" />
                  <span>إدارة الجداول</span>
                </Link>
                <Link
                  href={withSectionPath("/dashboard/admin/plan-completion")}
                  className="group inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold border border-blue-400/30 shadow-lg shadow-blue-900/30 transition-all hover:-translate-y-0.5"
                >
                  <ClipboardCheck className="w-4 h-4 group-hover:scale-110 transition-transform" />
                  <span>متابعة الإنجاز</span>
                </Link>
              </div>

              {/* Auto-refresh + Last updated */}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAutoRefresh((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all cursor-pointer ${
                    autoRefresh
                      ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/30 hover:bg-emerald-500/30"
                      : "bg-white/10 text-slate-300 border-white/15 hover:bg-white/20"
                  }`}
                  title="تفعيل أو إيقاف التحديث التلقائي كل 30 ثانية"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      autoRefresh
                        ? "bg-emerald-400 animate-pulse"
                        : "bg-slate-400"
                    }`}
                  />
                  <span>
                    {autoRefresh
                      ? "تحديث تلقائي كل 30ث"
                      : "التحديث التلقائي متوقف"}
                  </span>
                </button>

                {lastUpdated && (
                  <span className="text-[10px] text-blue-200/60 font-mono">
                    آخر تحديث:{" "}
                    {lastUpdated.toLocaleTimeString("ar-SA", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Smart Insight Banner */}
          {insight && (
            <div
              className={`flex items-start sm:items-center gap-3 rounded-2xl border bg-gradient-to-l p-3.5 sm:p-4 ${insight.color}`}
            >
              <div className="shrink-0 w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                <insight.icon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold leading-tight">{insight.title}</p>
                <p className="text-xs opacity-80 mt-0.5 leading-relaxed">
                  {insight.desc}
                </p>
              </div>
              {insight.type === "danger" || insight.type === "warning" ? (
                <button
                  type="button"
                  onClick={() =>
                    setReminderModal({
                      open: true,
                      mode: "bulk",
                      teacherItem: null,
                    })
                  }
                  className="shrink-0 hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold transition-colors border border-white/10"
                >
                  📢 تنبيه جماعي
                </button>
              ) : null}
            </div>
          )}
        </div>
      </header>
    );
  };

  return (
    <div className="p-3 sm:p-4 lg:p-6 space-y-6 max-w-[1600px] mx-auto">
      {/* 1. Executive Hero Command Banner */}
      {renderHeaderAdmin()}

      {/* 2. Executive KPI Cards */}
      <DashboardStatsGrid
        loading={loading}
        stats={stats}
        completionSummary={normalizedCompletionSummary}
        pendingFeedbackCount={pendingFeedbackCount}
      />

      {/* 3. Main Analytics & Teacher Completion Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7">
          <CompletionCommandPanel
            loading={loading}
            teachers={completionData?.teachers || []}
            summary={normalizedCompletionSummary}
            onPreviewTeacher={(teacher) => {
              setSelectedTeacherForPlan(teacher);
              setPlanModalOpen(true);
            }}
            onSendSingleReminder={(teacherItem) =>
              setReminderModal({
                open: true,
                mode: "single",
                teacherItem,
              })
            }
            onOpenBulkReminder={() =>
              setReminderModal({
                open: true,
                mode: "bulk",
                teacherItem: null,
              })
            }
          />
        </div>

        <div className="xl:col-span-5">
          <ScheduleAnalyticsPanel
            loading={loading}
            dayStats={dayStats}
            subjectStats={subjectStats}
            activeDaysCount={effectiveDays.length}
            periodsCount={periodsCount}
          />
        </div>
      </div>

      {/* 4. Quick Launchpad, Readiness, Feedback & Audit Timeline */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7">
          <QuickActionsAndHealth
            loading={loading}
            isAdmin={isAdmin}
            hasPermission={hasPermission}
            pendingFeedbackCount={pendingFeedbackCount}
            recentFeedback={recentFeedback}
            readinessChecks={readinessChecks}
          />
        </div>

        <div className="xl:col-span-5">
          <RecentActivityFeed
            loading={loading}
            logs={recentLogs}
            hasAuditAccess={hasAuditAccess}
          />
        </div>
      </div>

      {/* Interactive Modals */}
      <TeacherWeeklyPlanModal
        isOpen={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        teacher={selectedTeacherForPlan}
        initialWeekId={selectedWeekId}
        weeks={weeks}
        settings={settings}
        subjects={subjects}
        onSaveSuccess={() => fetchWeekData(selectedWeekId)}
      />

      <QuickReminderModal
        isOpen={reminderModal.open}
        onClose={() =>
          setReminderModal({ open: false, mode: "single", teacherItem: null })
        }
        mode={reminderModal.mode}
        teacherItem={reminderModal.teacherItem}
        weekLabel={selectedWeek?.label || "الأسبوع الحالي"}
        incompleteCount={incompleteTeachersCount}
        onSend={handleSendReminder}
      />
    </div>
  );
}