"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  LogOut,
  Phone,
  Rocket,
  Search,
  SkipForward,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { subjectsService } from "@/services/subjects.service";
import { timetableTemplatesService } from "@/services/timetableTemplates.service";
import { weeksService } from "@/services/schedules.service";
import {
  DEFAULT_SECTION,
  SECTIONS_META,
  getActiveSection,
  withSectionPath,
} from "@/lib/sections";

const SUBJECT_ICONS = {
  فنية: "🎨",
  رياضيات: "📐",
  رقمية: "💻",
  توحيد: "🕋",
  English: "🇬🇧",
  لغتي: "📖",
  بدنية: "⚽",
  تفسير: "📜",
  تفسر: "📜",
  اجتماعيات: "🌍",
  حديث: "💬",
  علوم: "🔬",
};

const SECTION_THEMES = {
  ebtday: {
    pageBg: "from-emerald-950 via-teal-950 to-slate-950",
    pill: "bg-emerald-500/20 border-emerald-400/30 text-emerald-200",
    accentBtn: "bg-emerald-600 hover:bg-emerald-700",
    stepActive: "bg-emerald-600 text-white border-emerald-600",
  },
  middle: {
    pageBg: "from-slate-950 via-blue-950 to-indigo-950",
    pill: "bg-blue-500/20 border-blue-400/30 text-blue-200",
    accentBtn: "bg-blue-600 hover:bg-blue-700",
    stepActive: "bg-blue-600 text-white border-blue-600",
  },
  thanawy: {
    pageBg: "from-slate-950 via-purple-950 to-indigo-950",
    pill: "bg-purple-500/20 border-purple-400/30 text-purple-200",
    accentBtn: "bg-purple-600 hover:bg-purple-700",
    stepActive: "bg-purple-600 text-white border-purple-600",
  },
};

const STEPS = [
  { id: 1, title: "الاسم الكامل", icon: User },
  { id: 2, title: "جدول الحصص", icon: CalendarDays },
  { id: 3, title: "المواد الدراسية", icon: BookOpen },
];

export default function CompleteProfilePage() {
  const { user, loading: authLoading, completeProfile, logout } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const [activeSection, setActiveSection] = useState(DEFAULT_SECTION);
  useEffect(() => {
    Promise.resolve().then(() => {
      setActiveSection(getActiveSection(pathname));
    });
  }, [pathname]);

  const sectionMeta = SECTIONS_META[activeSection] || SECTIONS_META.middle;
  const theme = SECTION_THEMES[activeSection] || SECTION_THEMES.middle;

  const [step, setStep] = useState(1);

  // Step 1: Name & Phone
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  // Step 2: Optional Vacant Timetable
  const [templates, setTemplates] = useState([]);
  const [weeks, setWeeks] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [selectedWeekId, setSelectedWeekId] = useState("");
  const [templateSearch, setTemplateSearch] = useState("");

  // Step 3: Subjects
  const [subjects, setSubjects] = useState([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
  const [subjectSearch, setSubjectSearch] = useState("");

  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Redirect if unauthenticated or already complete; otherwise prefill user fields
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(withSectionPath("/login", activeSection));
      return;
    }
    if (user.isProfileComplete && user.subjects && user.subjects.length > 0) {
      router.replace(
        withSectionPath(
          user.role?.isSystem ? "/dashboard/admin" : "/dashboard/teacher",
          user.section || activeSection,
        ),
      );
      return;
    }
    Promise.resolve().then(() => {
      if (user.name && user.name !== "معلم جديد") setName(user.name);
      if (user.phone) setPhone(user.phone);
      if (Array.isArray(user.subjects) && user.subjects.length > 0) {
        setSelectedSubjectIds(
          user.subjects.map((s) => (typeof s === "object" ? s._id : s)),
        );
      }
    });
  }, [user, authLoading, router, activeSection]);

  // Load subjects, available vacant templates, and weeks
  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;

    const loadInitial = async () => {
      try {
        setLoadingData(true);
        const [subjectsRes, templatesRes, weeksRes, currWeekRes] =
          await Promise.allSettled([
            subjectsService.getAll({ isActive: true }),
            timetableTemplatesService.getAll(),
            weeksService.getAll(),
            weeksService.getCurrent(),
          ]);

        if (cancelled) return;

        if (subjectsRes.status === "fulfilled") {
          setSubjects(subjectsRes.value?.data || []);
        } else {
          toast.error("تعذر تحميل قائمة المواد الدراسية");
        }

        if (templatesRes.status === "fulfilled") {
          setTemplates(templatesRes.value?.data || []);
        }

        if (weeksRes.status === "fulfilled") {
          const wks = weeksRes.value?.data || [];
          setWeeks(wks);
          const curr =
            currWeekRes.status === "fulfilled" ? currWeekRes.value?.data : null;
          setSelectedWeekId(curr?._id || wks[0]?._id || "");
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, toast]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t._id === selectedTemplateId) || null,
    [templates, selectedTemplateId],
  );

  // Sort templates so ones matching the entered teacher name appear first
  const filteredTemplates = useMemo(() => {
    const cleanTeacherName = name.trim().toLowerCase();
    const q = templateSearch.trim().toLowerCase();

    const list = q
      ? templates.filter((t) => t.name?.toLowerCase().includes(q))
      : [...templates];

    if (!cleanTeacherName) return list;
    const words = cleanTeacherName.split(/\s+/).filter((w) => w.length >= 2);

    return list.sort((a, b) => {
      const aName = (a.name || "").toLowerCase();
      const bName = (b.name || "").toLowerCase();
      const aScore = words.filter((w) => aName.includes(w)).length;
      const bScore = words.filter((w) => bName.includes(w)).length;
      return bScore - aScore;
    });
  }, [templates, templateSearch, name]);

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.nameEn?.toLowerCase().includes(q),
    );
  }, [subjects, subjectSearch]);

  const toggleSubject = (subId) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(subId)
        ? prev.filter((id) => id !== subId)
        : [...prev, subId],
    );
  };

  const handleNextFromStep1 = () => {
    const cleanName = name.trim();
    if (cleanName.length < 3) {
      toast.error("يرجى كتابة اسمك الكامل كما هو في جدول الحصص");
      return;
    }
    setStep(2);
  };

  const applyTemplateSubjectsAndAdvance = (tplId) => {
    const tpl = templates.find((t) => t._id === tplId);
    if (tpl && Array.isArray(tpl.subjects) && tpl.subjects.length > 0) {
      const tplSubIds = tpl.subjects.map((s) => s._id || s).filter(Boolean);
      setSelectedSubjectIds((prev) => [...new Set([...prev, ...tplSubIds])]);
    }
    setStep(3);
  };

  const handleSkipStep2 = () => {
    setSelectedTemplateId("");
    setStep(3);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 3) {
      setStep(1);
      toast.error("يرجى كتابة اسمك الكامل أولاً");
      return;
    }
    if (selectedSubjectIds.length === 0) {
      toast.error("يرجى اختيار مادة دراسية واحدة على الأقل");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: cleanName,
        phone: phone.trim(),
        subjectIds: selectedSubjectIds,
        ...(selectedTemplateId
          ? {
              templateId: selectedTemplateId,
              weekId: selectedWeekId || undefined,
            }
          : {}),
      };

      const updatedUser = await completeProfile(payload);
      toast.success(
        selectedTemplateId
          ? `مرحباً بك أ. ${updatedUser.name}! تم تفعيل حسابك وربط جدولك بنجاح 🎉`
          : `أهلاً بك أ. ${updatedUser.name}! تم تفعيل حسابك بنجاح 🎉`,
      );
      router.replace(
        withSectionPath(
          "/dashboard/teacher",
          updatedUser?.section || activeSection,
        ),
      );
    } catch (err) {
      const msg = err.response?.data?.message || "حدث خطأ أثناء حفظ البيانات";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || loadingData) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-blue-200 text-sm font-bold">
            جاري تجهيز خطوات التسجيل...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-linear-to-br ${theme.pageBg} flex items-center justify-center p-4 sm:p-6 lg:p-8`}
      dir="rtl"
    >
      <div className="w-full max-w-2xl space-y-5">
        {/* Top Header */}
        <div className="bg-white/10 backdrop-blur-md rounded-3xl p-5 sm:p-6 border border-white/15 text-white shadow-2xl text-center space-y-2.5">
          <span
            className={`inline-flex items-center gap-1.5 border px-3 py-1 rounded-full text-xs font-black ${theme.pill}`}
          >
            <span>تسجيل معلم جديد — {sectionMeta.label}</span>
          </span>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">
            إعداد حسابك في 3 خطوات سريعة
          </h1>
          <p className="text-blue-100/80 text-xs font-medium">
            الحساب المرتبط:{" "}
            <span className="font-mono font-bold text-white" dir="ltr">
              {user?.email}
            </span>
          </p>

          {/* 3-Step Progress Stepper */}
          <div className="pt-3 grid grid-cols-3 gap-2">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const isDone = step > s.id;
              const isCurrent = step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (s.id < step) setStep(s.id);
                  }}
                  disabled={s.id > step}
                  className={`p-2.5 rounded-2xl border text-center transition-all flex flex-col items-center gap-1 ${
                    isCurrent
                      ? "bg-white text-slate-900 border-white shadow-md"
                      : isDone
                        ? "bg-emerald-500/20 text-emerald-100 border-emerald-400/40 cursor-pointer hover:bg-emerald-500/30"
                        : "bg-white/5 text-white/50 border-white/10 cursor-not-allowed"
                  }`}
                >
                  <div className="flex items-center gap-1 text-xs font-black">
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    ) : (
                      <Icon className="w-4 h-4" />
                    )}
                    <span>الخطوة {s.id}</span>
                  </div>
                  <span className="text-[11px] font-bold truncate max-w-full">
                    {s.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Wizard Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl shadow-2xl p-5 sm:p-8 border border-slate-100 space-y-6"
        >
          {/* STEP 1: Name + Timetable Name Match Warning */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-lg font-black text-slate-900">
                  1. أدخل اسمك الكامل
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  سيظهر هذا الاسم في جداول الحصص وتقارير الخطط الأسبوعية.
                </p>
              </div>

              {/* Prominent Warning Banner */}
              <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs text-amber-950">
                  <p className="font-black text-sm">
                    تنبيه مهم: اكتب اسمك مطابقاً لاسمك في جدول الحصص!
                  </p>
                  <p className="font-semibold leading-relaxed text-amber-900">
                    يجب أن يكون الاسم الذي تكتبه هنا مطابقاً لاسمك المسجل في
                    جدول حصص المدرسة (مثال: الاسم الثلاثي المعتمد) حتى يتم ربط
                    جدولك وحصصك بدون أخطاء.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1.5">
                    الاسم الكامل للمعلم <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="اكتب اسمك كما هو في جدول الحصص..."
                    autoFocus
                    className="w-full px-4 py-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1.5">
                    رقم الجوال{" "}
                    <span className="text-slate-400 font-normal">
                      (اختياري)
                    </span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="05xxxxxxxx"
                      className="w-full px-4 pl-10 py-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-bold text-slate-900"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>إلغاء وتسجيل الخروج</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextFromStep1}
                  className={`inline-flex items-center justify-center gap-2 px-6 py-3 ${theme.accentBtn} text-white font-black text-sm rounded-xl shadow-md transition-all cursor-pointer`}
                >
                  <span>التالي: اختيار الجدول</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Choose Vacant Timetable OR Skip */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    2. اختر جدول الحصص الخاص بك
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">
                    إذا أعدت الإدارة جدولك مسبقاً اختره من القائمة، أو اضغط تخطي.
                  </p>
                </div>
                <span className="self-start sm:self-auto text-xs font-black px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                  {templates.length} جدول متاح
                </span>
              </div>

              {templates.length === 0 ? (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center space-y-2.5">
                  <CalendarDays className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-sm font-black text-slate-800">
                    لا توجد جداول شاغرة متاحة حالياً
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
                    لا تقلق! يمكنك تخطي هذه الخطوة الآن واختيار موادك، وستتمكن
                    لاحقاً من استعراض الجداول أو استلام جدولك من الإدارة.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {weeks.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <label className="text-xs font-bold text-slate-700 shrink-0">
                        تطبيق الحصص على أسبوع:
                      </label>
                      <select
                        value={selectedWeekId}
                        onChange={(e) => setSelectedWeekId(e.target.value)}
                        className="flex-1 px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none"
                      >
                        {weeks.map((w) => (
                          <option key={w._id} value={w._id}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {templates.length > 4 && (
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={templateSearch}
                        onChange={(e) => setTemplateSearch(e.target.value)}
                        placeholder="ابحث باسمك داخل الجداول المتاحة..."
                        className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {filteredTemplates.map((tpl) => {
                      const isSelected = selectedTemplateId === tpl._id;
                      const nameWords = name
                        .trim()
                        .toLowerCase()
                        .split(/\s+/)
                        .filter((w) => w.length >= 2);
                      const isSuggested =
                        nameWords.length > 0 &&
                        nameWords.some((w) =>
                          (tpl.name || "").toLowerCase().includes(w),
                        );

                      return (
                        <button
                          key={tpl._id}
                          type="button"
                          onClick={() =>
                            setSelectedTemplateId(isSelected ? "" : tpl._id)
                          }
                          className={`w-full text-right p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isSelected
                              ? "border-emerald-500 bg-emerald-50/70 shadow-sm"
                              : "border-slate-200 bg-white hover:border-blue-300"
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-black text-sm text-slate-900 truncate">
                                {tpl.name}
                              </p>
                              {isSuggested && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                                  <Sparkles className="w-3 h-3" />
                                  <span>مطابق لاسمك</span>
                                </span>
                              )}
                            </div>
                            {tpl.subjects?.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {tpl.subjects.map((s) => (
                                  <span
                                    key={s._id || s}
                                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700"
                                  >
                                    {s.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] font-black text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
                              {tpl.entries?.length || 0} حصة
                            </span>
                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                isSelected
                                  ? "bg-emerald-600 border-emerald-600 text-white"
                                  : "border-slate-300"
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>السابق</span>
                </button>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSkipStep2}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-black text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                    <span>تخطي هذه الخطوة</span>
                  </button>

                  {selectedTemplateId && (
                    <button
                      type="button"
                      onClick={() =>
                        applyTemplateSubjectsAndAdvance(selectedTemplateId)
                      }
                      className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 ${theme.accentBtn} text-white font-black text-xs sm:text-sm rounded-xl shadow-md cursor-pointer`}
                    >
                      <span>اعتماد الجدول والمتابعة</span>
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Choose Subjects */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    3. اختر المواد الدراسية الخاصة بك
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">
                    يمكنك اختيار مادة واحدة أو أكثر حسب جدولك.
                  </p>
                </div>
                <span className="self-start sm:self-auto text-xs font-black text-blue-700 bg-blue-50 px-3 py-1 rounded-lg border border-blue-200">
                  تم اختيار {selectedSubjectIds.length} مادة
                </span>
              </div>

              {selectedTemplate && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex items-center justify-between gap-2 text-xs">
                  <div className="text-emerald-900 font-bold">
                    ✅ الجدول المختار:{" "}
                    <span className="font-black">{selectedTemplate.name}</span>{" "}
                    (تم تحديد مواده تلقائياً ويمكنك تعديلها)
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-emerald-700 font-black underline shrink-0 cursor-pointer"
                  >
                    تغيير
                  </button>
                </div>
              )}

              {subjects.length > 8 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={subjectSearch}
                    onChange={(e) => setSubjectSearch(e.target.value)}
                    placeholder="ابحث عن المادة..."
                    className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[290px] overflow-y-auto p-0.5">
                {filteredSubjects.map((sub) => {
                  const isSelected = selectedSubjectIds.includes(sub._id);
                  const icon = SUBJECT_ICONS[sub.name] || "📖";
                  return (
                    <button
                      key={sub._id}
                      type="button"
                      onClick={() => toggleSubject(sub._id)}
                      className={`p-3 rounded-2xl border-2 text-right transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? "border-blue-600 bg-blue-50/80 shadow-sm ring-2 ring-blue-500/20"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-2xl">{icon}</span>
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center text-xs font-black ${
                            isSelected
                              ? "bg-blue-600 border-blue-600 text-white"
                              : "border-slate-300 bg-white text-transparent"
                          }`}
                        >
                          ✓
                        </div>
                      </div>
                      <div>
                        <span
                          className={`block font-black text-sm ${isSelected ? "text-blue-950" : "text-slate-900"}`}
                        >
                          {sub.name}
                        </span>
                        {sub.nameEn && (
                          <span className="text-[10px] text-slate-500 block truncate font-medium">
                            {sub.nameEn}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>السابق</span>
                </button>

                <button
                  type="submit"
                  disabled={submitting || selectedSubjectIds.length === 0}
                  className={`inline-flex items-center justify-center gap-2 px-7 py-3 ${theme.accentBtn} disabled:opacity-50 text-white font-black rounded-xl shadow-lg transition-all text-sm cursor-pointer`}
                >
                  {submitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>جاري تفعيل الحساب...</span>
                    </>
                  ) : (
                    <>
                      <Rocket className="w-4 h-4" />
                      <span>حفظ وتفعيل الحساب والدخول</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
