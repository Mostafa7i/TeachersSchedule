"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Copy,
  Globe,
  KeyRound,
  LogOut,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { platformService } from "@/services/platform.service";
import {
  SECTIONS_META,
  setActiveSectionCookie,
  withSectionPath,
} from "@/lib/sections";
import Modal from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui";
import {
  CredentialsShareModal,
  ResetPasswordModal,
} from "@/components/admin/users/UserCredentialsModals";
import {
  formatLastLogin,
  generateReadablePassword,
  generateUsernameFromText,
} from "@/components/admin/users/userHelpers";

export default function PlatformDashboardPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create Section Admin Modal
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminForm, setAdminForm] = useState({
    section: "ebtday",
    name: "",
    username: "",
    email: "",
    password: "",
  });
  const [saving, setSaving] = useState(false);

  // Reset Password & Credentials Share Modals
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [createdCredentials, setCreatedCredentials] = useState(null);

  const fetchOverview = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        const res = await platformService.getOverview();
        setOverview(res.data || null);
      } catch (err) {
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          return;
        }
        toast.error("تعذر جلب إحصائيات الأقسام");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/platform/login");
      return;
    }
    if (!user.isPlatformAdmin) {
      router.replace(
        withSectionPath(
          user.role?.isSystem ? "/dashboard/admin" : "/dashboard/teacher",
          user.section || "middle",
        ),
      );
      return;
    }
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchOverview();
    });
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, fetchOverview]);

  const handleOpenCreateAdmin = (sectionKey) => {
    const meta = SECTIONS_META[sectionKey];
    setAdminForm({
      section: sectionKey,
      name: "",
      username: "",
      email: "",
      password: generateReadablePassword(),
    });
    setAdminModalOpen(true);
    if (!meta) return;
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (!adminForm.name.trim()) {
      toast.error("يرجى إدخال اسم مدير القسم");
      return;
    }
    if (!adminForm.username.trim() && !adminForm.email.trim()) {
      toast.error("يرجى إدخال اسم المستخدم أو البريد الإلكتروني");
      return;
    }
    if (adminForm.password.length < 6) {
      toast.error("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
      return;
    }

    setSaving(true);
    try {
      const res = await platformService.createSectionAdmin({
        section: adminForm.section,
        name: adminForm.name.trim(),
        username: adminForm.username.trim() || undefined,
        email: adminForm.email.trim() || undefined,
        password: adminForm.password,
      });
      const created = res.data;
      toast.success(res.message || "تم إنشاء مدير القسم بنجاح");
      setAdminModalOpen(false);
      setCreatedCredentials({
        userId: created?._id,
        name: created?.name || adminForm.name.trim(),
        loginId:
          created?.username ||
          adminForm.username.trim() ||
          created?.email ||
          adminForm.email.trim(),
        password: adminForm.password,
        section: adminForm.section,
        isSystemRole: true,
        isReset: false,
      });
      fetchOverview(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل إنشاء مدير القسم");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAdmin = async (adminItem) => {
    try {
      const res = await platformService.toggleSectionAdminStatus(adminItem._id);
      toast.success(res.message || "تم تحديث حالة الحساب");
      fetchOverview(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل تحديث حالة الحساب");
    }
  };

  const handleResetAdminPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 6) {
      toast.error("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
      return;
    }
    setSaving(true);
    try {
      await platformService.resetSectionAdminPassword(
        resetTarget._id,
        newPassword,
      );
      toast.success("تم تعيين كلمة المرور الجديدة بنجاح");
      setCreatedCredentials({
        userId: resetTarget._id,
        name: resetTarget.name,
        loginId: resetTarget.username || resetTarget.email,
        password: newPassword,
        section: resetTarget.sectionKey,
        isSystemRole: true,
        isReset: true,
      });
      setResetTarget(null);
      setNewPassword("");
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل تعيين كلمة المرور");
    } finally {
      setSaving(false);
    }
  };

  const handleCopySectionLink = async (routePrefix, label) => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${routePrefix}/login`
        : `${routePrefix}/login`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`تم نسخ رابط دخول ${label}`);
    } catch {
      toast.error("تعذر النسخ التلقائي");
    }
  };

  if (authLoading || (!user && !overview)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <div className="inline-block w-10 h-10 border-4 border-slate-800 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-bold text-slate-500">
            جاري تحميل لوحة مدير المنصة...
          </p>
        </div>
      </div>
    );
  }

  if (!user?.isPlatformAdmin) return null;

  const totals = overview?.totals || {
    sectionsCount: 3,
    totalTeachers: 0,
    activeTeachers: 0,
    totalAdmins: 0,
    totalSchedules: 0,
    totalCompleted: 0,
    overallCompletionPercentage: 0,
    totalPendingFeedback: 0,
    totalVacantTemplates: 0,
  };
  const sections = overview?.sections || [];

  return (
    <div className="min-h-screen bg-slate-50" dir="rtl">
      {/* Top Executive Header */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-lg shrink-0">
              <Globe className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight">
                لوحة مدير المنصة الموحدة
              </h1>
              <p className="text-xs text-slate-300">
                متابعة جميع الأقسام التعليمية (الابتدائي • المتوسط • الثانوي)
                وإدارة مدراء الأنظمة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => fetchOverview(true)}
              disabled={loading || refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 text-xs font-bold transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Global Platform KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                إجمالي المعلمين بالمنصة
              </span>
              <Users className="w-4 h-4 text-blue-600" />
            </div>
            <p className="text-2xl font-black text-slate-900">
              {loading ? "—" : totals.totalTeachers}
            </p>
            <p className="text-[11px] font-semibold text-emerald-600">
              {totals.activeTeachers} حساب نشط عبر {totals.sectionsCount} أقسام
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                نسبة إنجاز الخطط العامة
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-black text-emerald-700">
              {loading ? "—" : `${totals.overallCompletionPercentage}%`}
            </p>
            <p className="text-[11px] font-semibold text-slate-500">
              {totals.totalCompleted} من {totals.totalSchedules} حصة بالأسبوع الحالي
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                مدراء الأقسام المستقلون
              </span>
              <ShieldCheck className="w-4 h-4 text-purple-600" />
            </div>
            <p className="text-2xl font-black text-purple-700">
              {loading ? "—" : totals.totalAdmins}
            </p>
            <p className="text-[11px] font-semibold text-slate-500">
              إدارة مستقلة لكل مرحلة دراسية
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                الشواغر والملاحظات المعلقة
              </span>
              <MessageSquare className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-black text-amber-700">
              {loading ? "—" : totals.totalVacantTemplates}
            </p>
            <p className="text-[11px] font-semibold text-slate-500">
              جداول شاغرة • {totals.totalPendingFeedback} ملاحظة بانتظار الرد
            </p>
          </div>
        </section>

        {/* Sections Grid (الابتدائي - المتوسط - الثانوي) */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {loading
            ? Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4"
                >
                  <Skeleton className="h-16 w-full rounded-2xl" />
                  <Skeleton className="h-24 w-full rounded-2xl" />
                  <Skeleton className="h-28 w-full rounded-2xl" />
                </div>
              ))
            : sections.map((sec) => {
                const meta = SECTIONS_META[sec.section] || SECTIONS_META.middle;
                return (
                  <div
                    key={sec.section}
                    className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col"
                  >
                    {/* Section Banner */}
                    <div
                      className={`bg-gradient-to-l ${meta.gradientClass} text-white p-5 space-y-2`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-black backdrop-blur-xs">
                          <span>{sec.label}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopySectionLink(sec.routePrefix, sec.label)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold transition-colors cursor-pointer"
                          title="نسخ رابط دخول القسم"
                        >
                          <Copy className="w-3 h-3" />
                          <span dir="ltr">{sec.routePrefix}</span>
                        </button>
                      </div>

                      <div>
                        <h2 className="text-lg font-black truncate">
                          {sec.schoolName}
                        </h2>
                        <p className="text-xs text-white/85">
                          {sec.currentWeek
                            ? `الأسبوع الحالي: ${sec.currentWeek.label}`
                            : "لم يتم تفعيل أسبوع بعد"}
                        </p>
                      </div>
                    </div>

                    {/* Section Metrics */}
                    <div className="p-5 space-y-4 flex-1 flex flex-col">
                      {/* Completion Progress */}
                      <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-600">
                            نسبة إنجاز الأسبوع
                          </span>
                          <span className="text-slate-900 font-black">
                            {sec.completionPercentage}% ({sec.completedSlots}/
                            {sec.schedulesCount})
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-l ${meta.gradientClass} transition-all duration-500`}
                            style={{ width: `${sec.completionPercentage}%` }}
                          />
                        </div>
                      </div>

                      {/* Mini Stats Grid */}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                          <Users className="w-4 h-4 mx-auto text-blue-600 mb-1" />
                          <p className="text-sm font-black text-slate-900">
                            {sec.teachersCount}
                          </p>
                          <p className="text-[10px] font-bold text-slate-500">
                            معلم
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                          <BookOpen className="w-4 h-4 mx-auto text-indigo-600 mb-1" />
                          <p className="text-sm font-black text-slate-900">
                            {sec.subjectsCount}
                          </p>
                          <p className="text-[10px] font-bold text-slate-500">
                            مادة
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                          <CalendarDays className="w-4 h-4 mx-auto text-amber-600 mb-1" />
                          <p className="text-sm font-black text-slate-900">
                            {sec.vacantTemplatesCount}
                          </p>
                          <p className="text-[10px] font-bold text-slate-500">
                            شاغر
                          </p>
                        </div>
                      </div>

                      {/* Independent Section Admins */}
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-slate-500" />
                            <span>مدراء القسم ({sec.adminsCount})</span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleOpenCreateAdmin(sec.section)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>إضافة مدير</span>
                          </button>
                        </div>

                        <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5">
                          {sec.admins.length === 0 ? (
                            <p className="text-xs text-slate-400 italic py-2">
                              لا يوجد مدراء مضافون لهذا القسم
                            </p>
                          ) : (
                            sec.admins.map((adm) => {
                              const last = formatLastLogin(adm);
                              return (
                                <div
                                  key={adm._id}
                                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900 truncate">
                                      {adm.name}
                                    </p>
                                    <p
                                      className="text-[11px] font-mono text-slate-500 truncate"
                                      dir="ltr"
                                    >
                                      {adm.username
                                        ? `@${adm.username}`
                                        : adm.email}
                                    </p>
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                      آخر دخول:{" "}
                                      {last.known ? last.label : "لم يسجل بعد"}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleAdmin(adm)}
                                      title={
                                        adm.isActive
                                          ? "تعطيل الحساب"
                                          : "تفعيل الحساب"
                                      }
                                      className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                                        adm.isActive
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                          : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                                      }`}
                                    >
                                      {adm.isActive ? (
                                        <UserCheck className="w-3.5 h-3.5" />
                                      ) : (
                                        <UserX className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetTarget({
                                          ...adm,
                                          sectionKey: sec.section,
                                        });
                                        setNewPassword(generateReadablePassword());
                                      }}
                                      title="تغيير كلمة المرور"
                                      className="p-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 cursor-pointer"
                                    >
                                      <KeyRound className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Enter Section Admin Panel */}
                      <div className="pt-2 border-t border-slate-100">
                        <Link
                          href={`${sec.routePrefix}/dashboard/admin`}
                          onClick={() => setActiveSectionCookie(sec.section)}
                          className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-l ${meta.gradientClass} text-white text-xs font-black shadow-sm hover:opacity-95 transition-opacity`}
                        >
                          <span>الدخول لإدارة {sec.shortLabel}</span>
                          <ArrowUpLeft className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
        </section>
      </main>

      {/* Create Independent Section Admin Modal */}
      <Modal
        isOpen={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        title={`إضافة مدير مستقل — ${SECTIONS_META[adminForm.section]?.label || ""}`}
        size="sm"
        footer={
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setAdminModalOpen(false)}
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleCreateAdmin}
              disabled={saving}
              className="px-5 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
            >
              {saving ? "جاري الإنشاء..." : "إنشاء مدير القسم"}
            </button>
          </div>
        }
      >
        <form onSubmit={handleCreateAdmin} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              القسم
            </label>
            <select
              value={adminForm.section}
              onChange={(e) =>
                setAdminForm({ ...adminForm, section: e.target.value })
              }
              className="w-full px-3 py-2 text-sm font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none"
            >
              <option value="ebtday">القسم الابتدائي (/ebtday)</option>
              <option value="middle">القسم المتوسط (/middle)</option>
              <option value="thanawy">القسم الثانوي (/thanawy)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              الاسم الكامل <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={adminForm.name}
              onChange={(e) =>
                setAdminForm({ ...adminForm, name: e.target.value })
              }
              required
              placeholder="مثال: أ. خالد عبدالله"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-700">
                اسم المستخدم للدخول
              </label>
              <button
                type="button"
                onClick={() =>
                  setAdminForm((prev) => ({
                    ...prev,
                    username: generateUsernameFromText(prev.name || "admin"),
                  }))
                }
                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>توليد</span>
              </button>
            </div>
            <input
              type="text"
              value={adminForm.username}
              onChange={(e) =>
                setAdminForm({
                  ...adminForm,
                  username: e.target.value.replace(/\s+/g, ""),
                })
              }
              placeholder="admin.ebtday2"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
              dir="ltr"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              البريد الإلكتروني (اختياري)
            </label>
            <input
              type="email"
              value={adminForm.email}
              onChange={(e) =>
                setAdminForm({ ...adminForm, email: e.target.value })
              }
              placeholder="admin@school.com"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
              dir="ltr"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              كلمة المرور <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={adminForm.password}
              onChange={(e) =>
                setAdminForm({ ...adminForm, password: e.target.value })
              }
              required
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
              dir="ltr"
            />
          </div>
        </form>
      </Modal>

      <ResetPasswordModal
        key={resetTarget ? `platform-reset-${resetTarget._id}` : "platform-reset-closed"}
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        targetUser={resetTarget}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        saving={saving}
        onSubmit={handleResetAdminPassword}
      />

      <CredentialsShareModal
        credentials={createdCredentials}
        onClose={() => setCreatedCredentials(null)}
        onCopiedToast={(msg) => toast.success(msg)}
        onCopyErrorToast={(msg) => toast.error(msg)}
      />
    </div>
  );
}
