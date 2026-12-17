"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { schedulesService, weeksService } from "@/services/schedules.service";
import { subjectsService } from "@/services/subjects.service";
import { settingsService } from "@/services/settings.service";
import TeacherTimetableGrid from "@/components/schedule/TeacherTimetableGrid";
import TeacherOnboardingModal from "@/components/auth/TeacherOnboardingModal";
import AvailableTimetablesModal from "@/components/schedule/AvailableTimetablesModal";
import TeacherSettingsView from "@/components/teacher/TeacherSettingsView";
import { TableSkeleton, ErrorBoundary } from "@/components/ui";
import TeacherWeeklyPlanPreviewPage from "@/components/schedule/TeacherWeeklyPlanPreviewPage";

const isBlank = (value) => !value || value.trim() === "";

export default function TeacherDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("plan");
  const [weeks, setWeeks] = useState([]);
  const [currentWeek, setCurrentWeek] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [availableModalOpen, setAvailableModalOpen] = useState(false);

  useEffect(() => {
    if (authLoading || !user) return;

    const loadInitialData = async () => {
      try {
        setLoading(true);
        const [weeksRes, currentWeekRes, subjectsRes, settingsRes] =
          await Promise.all([
            weeksService.getAll(),
            weeksService.getCurrent(),
            subjectsService.getAll({ isActive: true }),
            settingsService.get(),
          ]);

        const loadedWeeks = weeksRes.data || [];
        const activeWeek = currentWeekRes.data || loadedWeeks[0] || null;

        setWeeks(loadedWeeks);
        setCurrentWeek(activeWeek);
        setSubjects(subjectsRes.data || []);
        setSettings(settingsRes.data || null);

        if (activeWeek) {
          const schedulesRes = await schedulesService.getForTeacher(
            activeWeek._id,
          );
          setSchedules(schedulesRes.data?.schedules || []);
        }
      } catch (error) {
        if (error.response?.status === 401) return;
        console.error("Error loading teacher schedule:", error);
        toast.error("حدث خطأ أثناء تحميل بيانات الجدول");
      } finally {
        setLoading(false);
      }
    };

    loadInitialData();
  }, [authLoading, user, toast]);

  const effectiveDays =
    currentWeek?.activeDays?.length > 0
      ? currentWeek.activeDays
      : settings?.workDays || [
          "الأحد",
          "الإثنين",
          "الثلاثاء",
          "الأربعاء",
          "الخميس",
        ];
  const periodsCount = settings?.periodsCount || 6;
  const visibleSchedules = schedules.filter(
    (item) =>
      effectiveDays.includes(item.day) &&
      Number(item.period) >= 1 &&
      Number(item.period) <= periodsCount,
  );

  const totalAssignedClasses = visibleSchedules.length;
  const missingTitleCount = visibleSchedules.filter((item) =>
    isBlank(item.lessonTitle),
  ).length;
  const isExemptHw = (item) =>
    /بدنية|رياضة|حياتية/.test(
      (typeof item.subject === "object" ? item.subject?.name : item.subject) ||
        "",
    );
  const missingHomeworkCount = visibleSchedules.filter(
    (item) => !isExemptHw(item) && isBlank(item.homework),
  ).length;
  const incompleteSlotsCount = visibleSchedules.filter(
    (item) =>
      isBlank(item.lessonTitle) ||
      (!isExemptHw(item) && isBlank(item.homework)),
  ).length;
  const completedPlansCount = totalAssignedClasses - missingTitleCount;
  const homeworksCount = totalAssignedClasses - missingHomeworkCount;
  const hasIncompletePlan = !loading && incompleteSlotsCount > 0;

  const tabs = [
    { id: "plan", icon: "📝", label: "الخطة السريعة" },
    { id: "timetable", icon: "🗓️", label: "جدول الحصص" },
    { id: "settings", icon: "⚙️", label: "الإعدادات" },
  ];

  return (
    <main className="space-y-6 p-2 sm:p-6 lg:p-8" dir="rtl">
      {totalAssignedClasses === 0 && !loading && (
        <section
          aria-labelledby="empty-schedule-title"
          className="animate-fade-in rounded-3xl border-2 border-blue-200 bg-linear-to-l from-blue-50 via-indigo-50 to-emerald-50 p-6 text-center shadow-sm sm:p-8"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-linear-to-tr from-blue-600 to-indigo-600 text-3xl text-white shadow-lg shadow-blue-500/25">
            📋
          </div>
          <div className="mx-auto mt-4 max-w-xl space-y-1.5">
            <h2
              id="empty-schedule-title"
              className="text-lg font-black text-gray-900 sm:text-xl"
            >
              لم يتم تعيين جدول حصص لحسابك لهذا الأسبوع بعد
            </h2>
            <p className="text-xs font-medium leading-relaxed text-gray-600 sm:text-sm">
              إذا أعدت إدارة المدرسة الجدول مسبقاً، يمكنك اختياره وربطه بحسابك
              للبدء في كتابة عناوين الدروس والواجبات.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAvailableModalOpen(true)}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-linear-to-l from-blue-600 to-indigo-600 px-6 py-3 text-xs font-black text-white shadow-md transition hover:from-blue-700 hover:to-indigo-700 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 sm:text-sm"
          >
            <span aria-hidden="true">📋</span>
            <span>استعراض الجداول المتاحة بالمدرسة</span>
          </button>
        </section>
      )}

      <section className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-linear-to-l from-slate-900 via-blue-900 to-indigo-950 p-4 text-white shadow-xl sm:p-8 md:flex-row md:items-center">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-xl font-black sm:text-3xl">
            مرحباً، {user?.name || "معلمنا"}
          </h1>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-blue-200">
              المواد المسندة:
            </span>
            {user?.subjects?.length ? (
              user.subjects.map((subject) => (
                <span
                  key={subject._id || subject}
                  className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-bold text-white shadow-sm"
                  style={{ backgroundColor: subject.color || "#2563eb" }}
                >
                  <span>{subject.name || subject}</span>
                </span>
              ))
            ) : (
              <span className="text-xs text-blue-200">لم تُحدد بعد</span>
            )}
          </div>
        </div>

        <div className="flex w-full items-center justify-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-1 text-center backdrop-blur-md sm:w-auto sm:px-6">
          <div>
            <span className="block text-2xl font-black text-white">
              {loading ? (
                <p className="w-5 h-5 border-2 border-b border-b-indigo-400 mx-auto rounded-full animate-spin"></p>
              ) : (
                totalAssignedClasses
              )}
            </span>
            <span className="text-[11px] font-semibold text-blue-200">
              حصصك بالجدول
            </span>
          </div>
          <div className="h-8 w-px bg-white/20" aria-hidden="true" />
          <div>
            <span className="block text-2xl font-black text-emerald-300">
              {loading ? (
                <p className="w-5 h-5 border-2 border-b border-b-indigo-400 mx-auto rounded-full animate-spin"></p>
              ) : (
                completedPlansCount
              )}
            </span>
            <span className="text-[11px] font-semibold text-blue-200">
              دروس لها عنوان
            </span>
          </div>
          <div className="h-8 w-px bg-white/20" aria-hidden="true" />
          <div>
            <span className="block text-2xl font-black text-amber-300">
              {loading ? (
                <p className="w-5 h-5 border-2 border-b border-b-indigo-400 mx-auto rounded-full animate-spin"></p>
              ) : (
                homeworksCount
              )}
            </span>
            <span className="text-[11px] font-semibold text-blue-200">
              واجبات مسجلة
            </span>
          </div>
        </div>
      </section>

      <div className="flex flex-col items-stretch justify-between gap-4 border-b border-gray-200 sm:flex-row sm:items-center">
        <nav
          aria-label="أقسام لوحة المعلم"
          className="flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl bg-gray-100 p-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={activeTab === tab.id ? "page" : undefined}
              className={`relative flex min-w-max flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm ${
                activeTab === tab.id
                  ? "bg-white text-blue-900 shadow-sm"
                  : "text-gray-600 hover:bg-white/70 hover:text-gray-900"
              }`}
            >
              <span aria-hidden="true">{tab.icon}</span>
              <span>{tab.label}</span>
              {tab.id === "plan" && hasIncompletePlan && (
                <span
                  className="h-2 w-2 rounded-full bg-red-600"
                  title="توجد بيانات ناقصة"
                  aria-label="توجد بيانات ناقصة"
                />
              )}
            </button>
          ))}
        </nav>
      </div>

      <ErrorBoundary title="تعذر عرض بيانات خطة المعلم">
        {loading ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
            <TableSkeleton rows={8} cols={6} />
          </div>
        ) : activeTab === "settings" ? (
          <TeacherSettingsView />
        ) : activeTab === "timetable" ? (
          <div className="space-y-4">
            <TeacherTimetableGrid
              teacher={user}
              week={currentWeek}
              schedules={schedules}
              settings={settings}
              editable={false}
              containerId="teacher-official-timetable-container"
            />
          </div>
        ) : (
          <div className="space-y-2">
            <TeacherWeeklyPlanPreviewPage
              initialWeeks={weeks}
              initialCurrentWeek={currentWeek}
              initialSchedules={schedules}
              initialSubjects={subjects}
              initialSettings={settings}
            />
          </div>
        )}
      </ErrorBoundary>

      <AvailableTimetablesModal
        isOpen={availableModalOpen}
        onClose={() => setAvailableModalOpen(false)}
        onClaimed={() => window.location.reload()}
      />

      <TeacherOnboardingModal
        isOpen={Boolean(
          user && !user.isProfileComplete && !user.role?.isSystem,
        )}
        onComplete={() => window.location.reload()}
      />
    </main>
  );
}
