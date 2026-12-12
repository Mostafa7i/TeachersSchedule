"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { usersService } from "@/services/users.service";
import { rolesService } from "@/services/roles.service";
import { subjectsService } from "@/services/subjects.service";
import { timetableTemplatesService } from "@/services/timetableTemplates.service";
import { weeksService } from "@/services/schedules.service";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Badge from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui";

function generateReadablePassword() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateUsernameFromText(name) {
  const map = {
    أ: "a", إ: "a", آ: "a", ا: "a", ب: "b", ت: "t", ث: "th", ج: "g",
    ح: "h", خ: "kh", د: "d", ذ: "z", ر: "r", ز: "z", س: "s", ش: "sh",
    ص: "s", ض: "d", ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "q",
    ك: "k", ل: "l", م: "m", ن: "n", ه: "h", ة: "a", و: "w", ي: "y", ى: "a",
  };
  const base = String(name || "")
    .trim()
    .toLowerCase()
    .split("")
    .map((ch) => map[ch] || (/[a-z0-9]/.test(ch) ? ch : ch === " " ? "." : ""))
    .join("")
    .replace(/\.+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 14);
  const suffix = Math.floor(10 + Math.random() * 89);
  return base && base.length >= 2 ? `${base}${suffix}` : `teacher${Math.floor(100 + Math.random() * 899)}`;
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [vacantTemplates, setVacantTemplates] = useState([]);
  const [weeks, setWeeks] = useState([]);
  const [loading, setLoading] = useState(true);

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Search & Filter
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Modals
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [resetPwdModalOpen, setResetPwdModalOpen] = useState(false);
  const [targetResetUser, setTargetResetUser] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);

  // Form State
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
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // بعض نسخ الـ API تستخدم اسمًا مختلفًا للحقل؛ نوحّدها في الواجهة.
  const getLastLoginValue = (user) =>
    user?.lastLogin ??
    user?.lastLoginAt ??
    user?.last_login ??
    user?.lastSeenAt ??
    user?.lastSeen ??
    null;

  const formatLastLogin = (user) => {
    const value = getLastLoginValue(user);
    if (!value) {
      return { label: "لم يسجل دخول بعد", detail: "—", known: false };
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return { label: "بيانات دخول غير صالحة", detail: "—", known: false };
    }
    return {
      label: date.toLocaleDateString("ar-EG", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
      detail: date.toLocaleTimeString("ar-EG", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      known: true,
    };
  };

  const fetchUsers = async (targetPage = page, isRefresh = false) => {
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
      setUsers(res.data || []);
      if (res.meta) {
        setTotalPages(res.meta.pages || 1);
        setTotalCount(res.meta.total ?? (res.data?.length || 0));
        setPage(res.meta.page || targetPage);
      } else {
        setTotalCount(res.data?.length || 0);
        setTotalPages(1);
      }
    } catch (err) {
      toast.error("فشل جلب قائمة المستخدمين");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchTemplatesAndWeeks = async () => {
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
        if (curr?._id || wks[0]?._id) {
          setFormData((prev) => ({
            ...prev,
            weekId: prev.weekId || curr?._id || wks[0]?._id || "",
          }));
        }
      }
    } catch {
      // ignore optional metadata failure
    }
  };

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
  }, []);

  // لا نعيد تحميل الأدوار والمواد مع كل حرف في البحث، ونؤخر البحث قليلًا.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      fetchUsers(1);
    }, search ? 350 : 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, roleFilter, statusFilter, limit]);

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
      weekId: weeks[0]?._id || "",
      isActive: true,
    });
    setShowUserPassword(true);
    fetchTemplatesAndWeeks();
    setUserModalOpen(true);
  };

  const handleOpenEdit = (user) => {
    setEditingUser(user);
    setFormData({
      name: user.name,
      username: user.username || "",
      email: user.email?.endsWith("@teacher.local") ? "" : user.email || "",
      password: "",
      role: user.role?._id || user.role || "",
      subjects: (user.subjects || []).map((s) => s._id || s),
      templateId: "",
      weekId: weeks[0]?._id || "",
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
          name: formData.name,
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
        toast.success(res.message || "تمت إضافة المستخدم بنجاح ✅");
        setUserModalOpen(false);
        setCopiedCreds(false);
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
        });
        fetchUsers(1);
        fetchTemplatesAndWeeks();
      }
    } catch (err) {
      const msg = err.response?.data?.message || "فشل حفظ بيانات المستخدم";
      toast.error(msg);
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
      const msg = err.response?.data?.message || "فشل تغيير حالة الحساب";
      toast.error(msg);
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
      setNewPassword("");
    } catch (err) {
      const msg = err.response?.data?.message || "فشل إعادة تعيين كلمة المرور";
      toast.error(msg);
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
      const msg = err.response?.data?.message || "فشل حذف المستخدم";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
  };

  const handleSubjectToggle = (subjId) => {
    setFormData((prev) => {
      const exists = prev.subjects.includes(subjId);
      if (exists) {
        return {
          ...prev,
          subjects: prev.subjects.filter((id) => id !== subjId),
        };
      } else {
        return { ...prev, subjects: [...prev.subjects, subjId] };
      }
    });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900">
            إدارة المستخدمين والمعلمين
          </h1>
          <p className="text-gray-500 text-sm mt-0.5">
            إضافة المعلمين والمشرفين، إسناد المواد الدراسية، وتعيين الأدوار
            والصلاحيات.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => fetchUsers(page, true)}
            disabled={loading || refreshing}
            className="inline-flex items-center justify-center gap-2 border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-bold px-3.5 py-2.5 rounded-xl shadow-sm transition-all text-sm disabled:opacity-50"
            title="تحديث قائمة المستخدمين"
          >
            <span className={refreshing ? "animate-spin" : ""}>↻</span>
            <span className="hidden sm:inline">تحديث</span>
          </button>
          <button
            onClick={handleOpenAdd}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-sm hover:shadow transition-all text-sm"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 4v16m8-8H4"
            />
          </svg>
            <span>إضافة مستخدم جديد</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="البحث بالاسم أو البريد الإلكتروني..."
              className="w-full px-4 py-2.5 text-xs sm:text-sm bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none pe-10"
            />
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              🔍
            </span>
          </div>

          {/* Role Filter */}
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3.5 py-2.5 text-xs sm:text-sm font-semibold bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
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
            className="px-3.5 py-2.5 text-xs sm:text-sm font-semibold bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
          >
            <option value="">جميع الحالات</option>
            <option value="true">نشط</option>
            <option value="false">معطل</option>
          </select>
          {(search || roleFilter || statusFilter) && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 underline underline-offset-2"
            >
              مسح الفلاتر
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-gray-500 font-bold">
          <div>
            إجمالي المستخدمين:{" "}
            <span className="text-blue-600 font-black">{totalCount}</span>
          </div>
          {totalPages > 1 && (
            <div className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded-lg border border-blue-100">
              صفحة {page} من {totalPages}
            </div>
          )}
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-600 font-bold">
                <th className="px-6 py-4">المستخدم</th>
                <th className="px-6 py-4">الدور الوظيفي</th>
                <th className="px-6 py-4">المواد المسندة</th>
                <th className="px-6 py-4 text-center">الحالة</th>
                <th className="px-6 py-4 text-center">آخر دخول</th>
                <th className="px-6 py-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs sm:text-sm">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-6 py-4">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-gray-400"
                  >
                    لا يوجد مستخدمون مطابقون لمعايير البحث
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr
                    key={u._id}
                    className="hover:bg-blue-50/30 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center text-sm flex-shrink-0">
                          {u.name?.trim()?.charAt(0) || "م"}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{u.name}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {u.username && (
                              <span
                                className="text-[11px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.2 rounded"
                                dir="ltr"
                              >
                                @{u.username}
                              </span>
                            )}
                            {u.email && !u.email.endsWith("@teacher.local") && (
                              <span
                                className="text-xs text-gray-400 font-mono"
                                dir="ltr"
                              >
                                {u.email}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <Badge variant={u.role?.isSystem ? "purple" : "info"}>
                        {u.role?.name || "مستخدم"}
                      </Badge>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1.5 max-w-xs">
                        {u.subjects && u.subjects.length > 0 ? (
                          u.subjects.map((s) => (
                            <span
                              key={s._id || s}
                              className="px-2 py-0.5 rounded text-[11px] font-bold text-white shadow-xs"
                              style={{ backgroundColor: s.color || "#3b82f6" }}
                            >
                              {s.name || "مادة"}
                            </span>
                          ))
                        ) : (
                          <span className="text-gray-300 text-xs italic">
                            لا توجد مواد مسندة
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={() => handleToggleStatus(u)}
                        disabled={u._id === currentUser?._id}
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold transition-all ${
                          u.isActive
                            ? "bg-green-100 text-green-700 hover:bg-green-200"
                            : "bg-red-100 text-red-700 hover:bg-red-200"
                        } disabled:opacity-50`}
                      >
                        {u.isActive ? "● نشط" : "○ معطل"}
                      </button>
                    </td>

                    <td className="px-6 py-4 text-center">
                      {(() => {
                        const login = formatLastLogin(u);
                        return login.known ? (
                          <div className="inline-flex flex-col items-center rounded-lg bg-emerald-50 px-2.5 py-1 border border-emerald-100">
                            <span className="text-xs font-bold text-emerald-700">{login.label}</span>
                            <span className="text-[10px] text-emerald-600 font-mono">{login.detail}</span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-gray-50 px-2.5 py-1 text-[11px] font-semibold text-gray-400 border border-gray-100">
                            <span>○</span> {login.label}
                          </span>
                        );
                      })()}
                    </td>

                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {!u.role?.isSystem && (
                          <Link
                            href={`/dashboard/admin/teacher-timetables?teacherId=${u._id}`}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors"
                            title="تعيين أو تعديل جدول المعلم"
                          >
                            🗓️
                          </Link>
                        )}
                        <button
                          onClick={() => handleOpenEdit(u)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors"
                          title="تعديل البيانات"
                        >
                          ✏️
                        </button>
                        <button
                          onClick={() => {
                            setTargetResetUser(u);
                            setNewPassword("");
                            setResetPwdModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 transition-colors"
                          title="إعادة تعيين كلمة المرور"
                        >
                          🔑
                        </button>
                        {u._id !== currentUser?._id && (
                          <button
                            onClick={() => {
                              setUserToDelete(u);
                              setDeleteDialogOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                            title="حذف المستخدم"
                          >
                            🗑️
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="px-6 py-4 bg-gray-50/70 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-gray-600 font-medium">
            <span>عرض</span>
            <select
              value={limit}
              onChange={(e) => {
                const val = e.target.value === "all" ? "all" : Number(e.target.value);
                setLimit(val);
                setPage(1);
              }}
              className="px-2.5 py-1 text-xs font-bold bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value="all">الكل</option>
            </select>
            <span>مستخدم لكل صفحة • إجمالي: <strong className="text-gray-900">{totalCount}</strong></span>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextP = Math.max(page - 1, 1);
                  setPage(nextP);
                  fetchUsers(nextP);
                }}
                disabled={page <= 1}
                className="px-3.5 py-1.5 font-bold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
              >
                الصفحة السابقة
              </button>

              <div className="flex items-center gap-1 font-bold text-gray-700">
                <span>صفحة</span>
                <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-md font-black">{page}</span>
                <span>من</span>
                <span>{totalPages}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextP = Math.min(page + 1, totalPages);
                  setPage(nextP);
                  fetchUsers(nextP);
                }}
                disabled={page >= totalPages}
                className="px-3.5 py-1.5 font-bold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
              >
                الصفحة التالية
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit User Modal */}
      <Modal
        isOpen={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={
          editingUser
            ? "تعديل بيانات المستخدم"
            : "إضافة حساب معلم / مستخدم وتعيين جدوله"
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleSaveUser}
              disabled={saving}
              className="px-5 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
            >
              {saving ? "جاري الحفظ..." : editingUser ? "حفظ التعديلات" : "إنشاء الحساب"}
            </button>
          </>
        }
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          {/* Quick Vacant Template Assignment when creating */}
          {!editingUser && vacantTemplates.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-black text-emerald-950">
                  📋 تعيين جدول أسبوعي جاهز (من الشواغر - اختياري):
                </label>
                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                  {vacantTemplates.length} متاح
                </span>
              </div>
              <select
                value={formData.templateId}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold bg-white border border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="">-- بدون ربط بجدول شاغر الآن --</option>
                {vacantTemplates.map((tpl) => (
                  <option key={tpl._id} value={tpl._id}>
                    {tpl.name} ({tpl.entries?.length || 0} حصة)
                  </option>
                ))}
              </select>

              {formData.templateId && weeks.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-emerald-900 shrink-0">
                    تطبيق على أسبوع:
                  </span>
                  <select
                    value={formData.weekId}
                    onChange={(e) =>
                      setFormData({ ...formData, weekId: e.target.value })
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs font-bold bg-white border border-emerald-300 rounded-xl focus:outline-none"
                  >
                    {weeks.map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              الاسم الكامل <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              required
              placeholder="مثال: أحمد محمد علي"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-gray-700">
                اسم المستخدم للدخول (Username)
              </label>
              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    username: generateUsernameFromText(prev.name),
                  }))
                }
                className="text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                🎲 توليد تلقائي
              </button>
            </div>
            <input
              type="text"
              value={formData.username}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  username: e.target.value.replace(/\s+/g, ""),
                })
              }
              placeholder="مثال: ahmed.ali (إنجليزي وأرقام بدون مسافات)"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
              dir="ltr"
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              البريد الإلكتروني{" "}
              <span className="text-[11px] font-normal text-gray-400">
                (اختياري إذا أدخلت اسم المستخدم)
              </span>
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) =>
                setFormData({ ...formData, email: e.target.value })
              }
              placeholder="teacher@school.com (اختياري)"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
              dir="ltr"
              autoComplete={editingUser ? "username" : "email"}
            />
          </div>

          {!editingUser && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-gray-700">
                  كلمة المرور <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        password: generateReadablePassword(),
                      }))
                    }
                    className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    🎲 توليد كلمة مرور
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUserPassword(!showUserPassword)}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
                  >
                    {showUserPassword ? "إخفاء" : "إظهار"}
                  </button>
                </div>
              </div>
              <div className="relative">
                <input
                  type={showUserPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  required
                  placeholder="6 أحرف على الأقل"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                  dir="ltr"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowUserPassword(!showUserPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors p-1 cursor-pointer"
                  title={showUserPassword ? "إخفاء" : "إظهار"}
                >
                  {showUserPassword ? "👁️‍🗨️" : "👁️"}
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              الدور الوظيفي والصلاحيات <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.role}
              onChange={(e) =>
                setFormData({ ...formData, role: e.target.value })
              }
              required
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">-- اختر الدور --</option>
              {roles.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name} {r.isSystem ? "(نظام)" : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Subject Assignment Checkboxes */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              المواد الدراسية المسندة للمعلم
            </label>
            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 bg-gray-50 rounded-xl border border-gray-200">
              {subjects.map((subj) => {
                const checked = formData.subjects.includes(subj._id);
                return (
                  <label
                    key={subj._id}
                    className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer text-xs font-semibold transition-all ${
                      checked
                        ? "bg-blue-100 text-blue-900 border border-blue-300"
                        : "bg-white text-gray-700 hover:bg-gray-100 border border-gray-200"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleSubjectToggle(subj._id)}
                      className="rounded text-blue-600"
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: subj.color || "#3b82f6" }}
                    />
                    <span>{subj.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={resetPwdModalOpen}
        onClose={() => setResetPwdModalOpen(false)}
        title={`إعادة تعيين كلمة المرور: ${targetResetUser?.name}`}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setResetPwdModalOpen(false)}
              disabled={saving}
              className="px-4 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-xl"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleResetPassword}
              disabled={saving || !newPassword}
              className="px-5 py-2 text-sm font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-sm"
            >
              {saving ? "جاري التعيين..." : "تعيين كلمة المرور"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500">
              أدخل كلمة المرور الجديدة للمستخدم وسيتمكن من تسجيل الدخول بها
              فوراً.
            </p>
            <button
              type="button"
              onClick={() => setShowResetPassword(!showResetPassword)}
              className="text-[11px] font-bold text-amber-600 hover:text-amber-800 transition-colors whitespace-nowrap mr-2 cursor-pointer"
            >
              {showResetPassword ? "إخفاء" : "إظهار"}
            </button>
          </div>
          <div className="relative">
            <input
              type={showResetPassword ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="كلمة المرور الجديدة (6 أحرف على الأقل)"
              className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none font-bold"
              dir="ltr"
            />
            <button
              type="button"
              onClick={() => setShowResetPassword(!showResetPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors p-1 cursor-pointer"
              title={showResetPassword ? "إخفاء" : "إظهار"}
            >
              {showResetPassword ? "👁️‍🗨️" : "👁️"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Created User Credentials Share Modal */}
      <Modal
        isOpen={Boolean(createdCredentials)}
        onClose={() => setCreatedCredentials(null)}
        title="🎉 تم إنشاء الحساب بنجاح — بيانات الدخول"
        size="sm"
        footer={
          <div className="flex items-center justify-between w-full gap-2">
            {createdCredentials?.userId && (
              <Link
                href={`/dashboard/admin/teacher-timetables?teacherId=${createdCredentials.userId}`}
                className="px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl"
              >
                🗓️ تعديل جدول المعلم
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              className="px-5 py-2 text-xs font-black text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer mr-auto"
            >
              إغلاق
            </button>
          </div>
        }
      >
        {createdCredentials && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              انسخ بيانات الدخول التالية وأرسلها للمعلم{" "}
              <strong className="text-slate-900">
                {createdCredentials.name}
              </strong>{" "}
              ليتمكن من الدخول مباشرة بدون حساب Google:
            </p>

            {createdCredentials.assignedTemplateInfo && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-bold">
                ✅ تم ربط جدول: {createdCredentials.assignedTemplateInfo.templateName} (
                {createdCredentials.assignedTemplateInfo.schedulesCreated} حصة في{" "}
                {createdCredentials.assignedTemplateInfo.weekLabel})
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-bold">اسم المستخدم:</span>
                <span
                  className="font-mono font-black text-sm text-blue-800 bg-white px-2.5 py-1 rounded-lg border border-slate-200"
                  dir="ltr"
                >
                  {createdCredentials.loginId}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-bold">كلمة المرور:</span>
                <span
                  className="font-mono font-black text-sm text-emerald-800 bg-white px-2.5 py-1 rounded-lg border border-slate-200"
                  dir="ltr"
                >
                  {createdCredentials.password}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                const loginUrl =
                  typeof window !== "undefined"
                    ? `${window.location.origin}/login`
                    : "/login";
                const msg = `مرحباً أ. ${createdCredentials.name}\nتم إنشاء حسابك في منصة الجداول المدرسية:\n🔗 رابط الدخول: ${loginUrl}\n👤 اسم المستخدم: ${createdCredentials.loginId}\n🔑 كلمة المرور: ${createdCredentials.password}`;
                try {
                  await navigator.clipboard.writeText(msg);
                  setCopiedCreds(true);
                  toast.success("تم نسخ بيانات الدخول جاهزة للإرسال 📋");
                } catch {
                  toast.error("تعذر النسخ التلقائي");
                }
              }}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-colors cursor-pointer"
            >
              {copiedCreds
                ? "✓ تم نسخ الرسالة (جاهزة للصق في واتساب)"
                : "📋 نسخ بيانات الدخول جاهزة للواتساب"}
            </button>
          </div>
        )}
      </Modal>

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
