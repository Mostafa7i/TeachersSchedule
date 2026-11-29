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
    async ({ overrideWeekId = "" } = {}) => {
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
          await fetchWeekData(targetWeekId);
        }

        setLastUpdated(new Date());
      } catch (err) {
        console.error("Dashboard load error:", err);
        toast.error("حدث خطأ أثناء تحميل بيانات لوحة التحكم");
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

  const handleManualRefresh = () => {
    setRefreshing(true);
    fetchAllDashboardData({ overrideWeekId: selectedWeekId });
  };

  const handleWeekChange = async (newWeekId) => {
    setSelectedWeekId(newWeekId);
    if (!newWeekId || lastFetchedWeekRef.current === newWeekId) return;
    setRefreshing(true);
    try {
      await fetchWeekData(newWeekId);
      setLastUpdated(new Date());
    } finally {
      setRefreshing(false);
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

  // Filter week schedules strictly by active days & configured periods count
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

  // Separate real teachers from vacant timetable placeholders (slot_*@school.local)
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

  // Day-by-day load & preparation analytics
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

  // Subject breakdown analytics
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

  // System configuration readiness checks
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

  // Handlers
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

  // Consistent completion summary excluding vacant slot_* placeholders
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

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* 1. Executive Hero Command Banner */}
      <header className="relative rounded-3xl bg-gradient-to-bl from-slate-900 via-blue-950 to-indigo-950 text-white p-6 sm:p-8 shadow-xl overflow-hidden border border-slate-800/80">
        {/* Decorative subtle glow */}
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-blue-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 right-12 w-64 h-64 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Identity & Greeting */}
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
            </div>

            <div className="flex items-center gap-4">
              {schoolLogoUrl && (
                <div className="hidden sm:flex w-14 h-14 rounded-2xl bg-white p-1.5 shadow-lg shrink-0 items-center justify-center overflow-hidden">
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
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  {getGreeting()}، {user?.name || "مدير النظام"}
                </h1>
                <p className="text-blue-200/90 text-xs sm:text-sm mt-1 leading-relaxed">
                  نظرة شاملة على جاهزية الجداول الأسبوعية، نسب تحضير المعلمين،
                  وحركة النظام لحظة بلحظة.
                </p>
              </div>
            </div>

            {/* Active Days Badges */}
            {selectedWeek && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-bold text-blue-300 ml-1">
                  أيام الأسبوع المفعّلة:
                </span>
                {effectiveDays.map((day) => (
                  <span
                    key={day}
                    className="px-2 py-0.5 rounded-md bg-white/10 border border-white/10 text-[11px] font-bold text-white"
                  >
                    {day}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Right Controls: Week Switcher + Quick CTAs */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
            {/* Week Selector Box */}
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-2">
              <Calendar className="w-4 h-4 text-blue-200 mr-1.5 shrink-0" />
              <div className="min-w-[180px]">
                <select
                  aria-label="اختيار الأسبوع الدراسي"
                  value={selectedWeekId}
                  onChange={(e) => handleWeekChange(e.target.value)}
                  disabled={loading || weeks.length === 0}
                  className="w-full bg-transparent text-white text-xs sm:text-sm font-bold focus:outline-none cursor-pointer [&>option]:text-slate-900"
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
                  <span className="block text-[10px] text-blue-200/80 font-medium">
                    {formatWeekRange(selectedWeek)}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                title="تحديث البيانات"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            {/* Action CTAs */}
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard/admin/schedules"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-blue-50 text-xs font-black shadow-md transition-colors"
              >
                <CalendarRange className="w-4 h-4 text-blue-700" />
                <span>إدارة الجداول</span>
              </Link>
              <Link
                href="/dashboard/admin/plan-completion"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold border border-blue-400/30 shadow-md transition-colors"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>متابعة الإنجاز</span>
              </Link>
            </div>

            {lastUpdated && (
              <span className="text-[10px] text-blue-200/70 font-mono">
                آخر تحديث:{" "}
                {lastUpdated.toLocaleTimeString("ar-SA", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
          </div>
        </div>
      </header>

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
