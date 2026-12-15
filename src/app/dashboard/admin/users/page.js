"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  CalendarDays,
  FilterX,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { usersService } from "@/services/users.service";
import { rolesService } from "@/services/roles.service";
import { subjectsService } from "@/services/subjects.service";
import { timetableTemplatesService } from "@/services/timetableTemplates.service";
import { weeksService } from "@/services/schedules.service";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import UsersTableAndCards from "@/components/admin/users/UsersTableAndCards";
import UserFormModal from "@/components/admin/users/UserFormModal";
import {
  CredentialsShareModal,
  ResetPasswordModal,
} from "@/components/admin/users/UserCredentialsModals";
import {
  generateReadablePassword,
  generateUsernameFromText,
  isSyntheticLocalEmail,
} from "@/components/admin/users/userHelpers";
import { withSectionPath } from "@/lib/sections";

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [vacantTemplates, setVacantTemplates] = useState([]);
  const [weeks, setWeeks] = useState([]);
  const [currentWeekId, setCurrentWeekId] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Pagination & Filters
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Modals & Dialogs
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [resetPwdModalOpen, setResetPwdModalOpen] = useState(false);
  const [targetResetUser, setTargetResetUser] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    role: "",
    subjects: [],
    templateId: "",
    weekId: "",
    isActive: true,
  });

  const fetchSeqRef = useRef(0);

  const fetchTemplatesAndWeeks = useCallback(async () => {
    try {
      const [templatesRes, weeksRes, currWeekRes] = await Promise.allSettled([
        timetableTemplatesService.getAll(),
        weeksService.getAll(),
        weeksService.getCurrent(),
      ]);

      if (templatesRes.status === "fulfilled") {
        setVacantTemplates(templatesRes.value?.data || []);
      }

      if (weeksRes.status === "fulfilled") {
        const wks = weeksRes.value?.data || [];
        setWeeks(wks);
        const curr =
          currWeekRes.status === "fulfilled" ? currWeekRes.value?.data : null;
        const preferredWeekId = curr?._id || wks[0]?._id || "";
        if (preferredWeekId) {
          setCurrentWeekId(preferredWeekId);
          setFormData((prev) => ({
            ...prev,
            weekId: prev.weekId || preferredWeekId,
          }));
        }
      }
    } catch {
      // ignore optional metadata failure
    }
  }, []);

  const fetchUsers = useCallback(
    async (targetPage = 1, isRefresh = false) => {
      const seq = ++fetchSeqRef.current;
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        const params = {
          page: targetPage,
          limit: limit === "all" ? 0 : limit,
        };
        if (search) params.search = search;
        if (roleFilter) params.role = roleFilter;
        if (statusFilter) params.isActive = statusFilter;

        const res = await usersService.getAll(params);
        if (seq !== fetchSeqRef.current) return;

        setUsers(res.data || []);
        if (res.meta) {
          setTotalPages(res.meta.pages || 1);
          setTotalCount(res.meta.total ?? (res.data?.length || 0));
          setPage(res.meta.page || targetPage);
        } else {
          setTotalCount(res.data?.length || 0);
          setTotalPages(1);
        }
      } catch {
        if (seq === fetchSeqRef.current) {
          toast.error("فشل جلب قائمة المستخدمين");
        }
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [limit, search, roleFilter, statusFilter, toast],
  );

  useEffect(() => {
    const init = async () => {
      try {
        const [rolesRes, subjectsRes] = await Promise.all([
          rolesService.getAll(),
          subjectsService.getAll({ isActive: true }),
        ]);
        setRoles(rolesRes.data || []);
        setSubjects(subjectsRes.data || []);
        await fetchTemplatesAndWeeks();
      } catch (err) {
        console.error("Error fetching roles/subjects:", err);
      }
    };
    init();
  }, [fetchTemplatesAndWeeks]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        setPage(1);
        fetchUsers(1);
      },
      search ? 350 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [fetchUsers, search]);

  const handleOpenAdd = () => {
    setEditingUser(null);
    const defaultTeacherRole =
      roles.find((r) => /معلم|teacher/i.test(r.name) && !r.isSystem) ||
      roles.find((r) => !r.isSystem) ||
      roles[0];

    setFormData({
      name: "",
      username: "",
      email: "",
      password: generateReadablePassword(),
      role: defaultTeacherRole?._id || "",
      subjects: [],
      templateId: "",
      weekId: currentWeekId || weeks[0]?._id || "",
      isActive: true,
    });
    fetchTemplatesAndWeeks();
    setUserModalOpen(true);
  };

  const handleOpenEdit = (user) => {
    setEditingUser(user);
    setFormData({
      name: user.name,
      username: user.username || "",
      email: isSyntheticLocalEmail(user.email) ? "" : user.email || "",
      password: "",
      role: user.role?._id || user.role || "",
      subjects: (user.subjects || []).map((s) => s._id || s),
      templateId: "",
      weekId: currentWeekId || weeks[0]?._id || "",
      isActive: user.isActive,
    });
    setUserModalOpen(true);
  };

  const handleTemplateSelect = (tplId) => {
    const tpl = vacantTemplates.find((t) => t._id === tplId);
    setFormData((prev) => {
      if (!tpl) return { ...prev, templateId: "" };
      const tplSubIds = (tpl.subjects || []).map((s) => s._id || s);
      const nextName = prev.name.trim() ? prev.name : tpl.name;
      const nextUsername = prev.username.trim()
        ? prev.username
        : generateUsernameFromText(nextName);
      return {
        ...prev,
        templateId: tplId,
        name: nextName,
        username: nextUsername,
        subjects: [...new Set([...prev.subjects, ...tplSubIds])],
      };
    });
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error("يرجى إدخال الاسم الكامل");
      return;
    }
    if (!editingUser && formData.password.length < 6) {
      toast.error("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
      return;
    }
    if (!formData.username.trim() && !formData.email.trim()) {
      toast.error("يرجى إدخال اسم المستخدم أو البريد الإلكتروني");
      return;
    }
    if (!formData.role) {
      toast.error("يرجى اختيار الدور الوظيفي للمستخدم");
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        const res = await usersService.update(editingUser._id, {
          name: formData.name.trim(),
          username: formData.username.trim(),
          ...(formData.email.trim() ? { email: formData.email.trim() } : {}),
          role: formData.role,
          subjects: formData.subjects,
          isActive: formData.isActive,
        });
        setUsers((prev) =>
          prev.map((u) => (u._id === editingUser._id ? res.data : u)),
        );
        toast.success("تم تحديث بيانات المستخدم بنجاح ✅");
        setUserModalOpen(false);
      } else {
        const payload = {
          name: formData.name.trim(),
          username: formData.username.trim() || undefined,
          email: formData.email.trim() || undefined,
          password: formData.password,
          role: formData.role,
          subjects: formData.subjects,
          isActive: formData.isActive,
          ...(formData.templateId
            ? {
                templateId: formData.templateId,
                weekId: formData.weekId || undefined,
              }
            : {}),
        };
        const res = await usersService.create(payload);
        const created = res.data;
        const selectedRole = roles.find((r) => r._id === formData.role);
        toast.success(res.message || "تمت إضافة المستخدم بنجاح ✅");
        setUserModalOpen(false);
        setCreatedCredentials({
          userId: created?._id,
          name: created?.name || formData.name.trim(),
          loginId:
            created?.username ||
            formData.username.trim() ||
            created?.email ||
            formData.email.trim(),
          password: formData.password,
          assignedTemplateInfo: created?.assignedTemplateInfo || null,
          isSystemRole: Boolean(selectedRole?.isSystem),
          isReset: false,
        });
        fetchUsers(1);
        fetchTemplatesAndWeeks();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل حفظ بيانات المستخدم");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (user) => {
    try {
      const res = await usersService.toggleStatus(user._id);
      setUsers((prev) =>
        prev.map((u) =>
          u._id === user._id ? { ...u, isActive: res.data.isActive } : u,
        ),
      );
      toast.success(`تم ${res.data.isActive ? "تفعيل" : "تعطيل"} الحساب بنجاح`);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل تغيير حالة الحساب");
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      toast.error("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
      return;
    }
    setSaving(true);
    try {
      await usersService.resetPassword(targetResetUser._id, newPassword);
      toast.success("تم تعيين كلمة المرور الجديدة بنجاح 🔑");
      setResetPwdModalOpen(false);
      setCreatedCredentials({
        userId: targetResetUser._id,
        name: targetResetUser.name,
        loginId: targetResetUser.username || targetResetUser.email,
        password: newPassword,
        assignedTemplateInfo: null,
        isSystemRole: Boolean(targetResetUser.role?.isSystem),
        isReset: true,
      });
      setNewPassword("");
    } catch (err) {
      toast.error(
        err.response?.data?.message || "فشل إعادة تعيين كلمة المرور",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async () => {
    setSaving(true);
    try {
      await usersService.remove(userToDelete._id);
      toast.success("تم حذف المستخدم بنجاح 🗑️");
      setDeleteDialogOpen(false);
      fetchUsers(page);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل حذف المستخدم");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUsername = async (username) => {
    try {
      await navigator.clipboard.writeText(username);
      toast.success(`تم نسخ اسم المستخدم: @${username}`);
    } catch {
      toast.error("تعذر النسخ التلقائي");
    }
  };

  const clearFilters = () => {
    setSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
  };

  const handleSubjectToggle = (subjId) => {
    setFormData((prev) => ({
      ...prev,
      subjects: prev.subjects.includes(subjId)
        ? prev.subjects.filter((id) => id !== subjId)
        : [...prev.subjects, subjId],
    }));
  };

  const hasActiveFilters = Boolean(search || roleFilter || statusFilter);
  const activeUsersInView = users.filter((u) => u.isActive).length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              إدارة المستخدمين والمعلمين
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-0.5 leading-relaxed">
              إنشاء حسابات للمعلمين بدون Google، إسناد الجداول الشاغرة، وتوزيع
              المواد والأدوار.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <button
            type="button"
            onClick={() => fetchUsers(page, true)}
            disabled={loading || refreshing}
            className="inline-flex items-center justify-center gap-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold px-3.5 py-2.5 rounded-xl transition-all text-xs sm:text-sm disabled:opacity-50 cursor-pointer shrink-0"
            title="تحديث قائمة المستخدمين"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">تحديث</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 sm:px-5 py-2.5 rounded-xl shadow-sm hover:shadow transition-all text-xs sm:text-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>إضافة مستخدم / معلم</span>
          </button>
        </div>
      </div>

      {/* Quick KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-500 truncate">
              إجمالي الحسابات
            </p>
            <p className="text-lg sm:text-xl font-black text-slate-900">
              {totalCount}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-500 truncate">
              النشطون بالصفحة
            </p>
            <p className="text-lg sm:text-xl font-black text-emerald-700">
              {activeUsersInView}{" "}
              <span className="text-xs font-semibold text-slate-400">
                / {users.length}
              </span>
            </p>
          </div>
        </div>

        <Link
          href={withSectionPath("/dashboard/admin/schedules")}
          className="bg-white hover:bg-amber-50/40 rounded-2xl border border-slate-200/80 hover:border-amber-200 p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-500 truncate">
              شواغر جاهزة للربط
            </p>
            <p className="text-lg sm:text-xl font-black text-amber-700">
              {vacantTemplates.length}
            </p>
          </div>
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-500 truncate">
              الأدوار الوظيفية
            </p>
            <p className="text-lg sm:text-xl font-black text-purple-700">
              {roles.length}
            </p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs space-y-3 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-1 items-center gap-2.5">
          {/* Search Input */}
          <div className="relative sm:col-span-2 lg:flex-1 lg:min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم، اسم المستخدم، أو البريد..."
              className="w-full pr-10 pl-9 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                aria-label="مسح البحث"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Role Filter */}
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full lg:w-auto px-3.5 py-2.5 text-xs sm:text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
          >
            <option value="">جميع الأدوار</option>
            {roles.map((r) => (
              <option key={r._id} value={r._id}>
                {r.name}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full lg:w-auto px-3.5 py-2.5 text-xs sm:text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
          >
            <option value="">جميع الحالات</option>
            <option value="true">نشط</option>
            <option value="false">معطل</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="sm:col-span-2 lg:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-700 transition-colors cursor-pointer"
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>مسح الفلاتر</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-3 text-xs text-slate-500 font-bold pt-1 lg:pt-0 border-t border-slate-100 lg:border-t-0">
          <div>
            النتائج:{" "}
            <span className="text-blue-600 font-black">{totalCount}</span>
          </div>
          {totalPages > 1 && (
            <div className="bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-lg border border-blue-100">
              صفحة {page} من {totalPages}
            </div>
          )}
        </div>
      </div>

      {/* Responsive Table (Desktop) + Cards (Mobile) */}
      <UsersTableAndCards
        users={users}
        loading={loading}
        currentUserId={currentUser?._id}
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        limit={limit}
        hasActiveFilters={hasActiveFilters}
        onToggleStatus={handleToggleStatus}
        onEdit={handleOpenEdit}
        onResetPassword={(u) => {
          setTargetResetUser(u);
          setNewPassword(generateReadablePassword());
          setResetPwdModalOpen(true);
        }}
        onDelete={(u) => {
          setUserToDelete(u);
          setDeleteDialogOpen(true);
        }}
        onCopyUsername={handleCopyUsername}
        onPageChange={(nextPage) => {
          setPage(nextPage);
          fetchUsers(nextPage);
        }}
        onLimitChange={(nextLimit) => {
          setLimit(nextLimit);
          setPage(1);
        }}
        onClearFilters={clearFilters}
        onOpenAdd={handleOpenAdd}
      />

      {/* Add / Edit User Modal */}
      <UserFormModal
        key={userModalOpen ? `user-form-${editingUser?._id || "add"}` : "user-form-closed"}
        isOpen={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        editingUser={editingUser}
        saving={saving}
        formData={formData}
        setFormData={setFormData}
        roles={roles}
        subjects={subjects}
        vacantTemplates={vacantTemplates}
        weeks={weeks}
        onTemplateSelect={handleTemplateSelect}
        onSubjectToggle={handleSubjectToggle}
        onSave={handleSaveUser}
      />

      {/* Reset Password Modal */}
      <ResetPasswordModal
        key={resetPwdModalOpen ? `reset-pwd-${targetResetUser?._id || "open"}` : "reset-pwd-closed"}
        isOpen={resetPwdModalOpen}
        onClose={() => setResetPwdModalOpen(false)}
        targetUser={targetResetUser}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        saving={saving}
        onSubmit={handleResetPassword}
      />

      {/* Created / Reset User Credentials Share Modal */}
      <CredentialsShareModal
        credentials={createdCredentials}
        onClose={() => setCreatedCredentials(null)}
        onCopiedToast={(msg) => toast.success(msg)}
        onCopyErrorToast={(msg) => toast.error(msg)}
      />

      {/* Delete User Confirm Dialog */}
      <ConfirmDialog
        isOpen={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDeleteUser}
        title="تأكيد حذف المستخدم"
        message={`هل أنت متأكد من رغبتك في حذف حساب المستخدم "${userToDelete?.name}"؟ لا يمكن التراجع عن هذا الإجراء.`}
        confirmLabel="نعم، حذف الحساب"
        variant="danger"
        loading={saving}
      />
    </div>
  );
}
