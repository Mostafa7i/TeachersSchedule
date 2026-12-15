"use client";

import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  KeyRound,
  Mail,
  Pencil,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  FilterX,
} from "lucide-react";
import Badge from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui";
import { formatLastLogin, isSyntheticLocalEmail } from "./userHelpers";
import { withSectionPath } from "@/lib/sections";

function LastLoginBadge({ user }) {
  const login = formatLastLogin(user);
  if (!login.known) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-400 border border-slate-100">
        <Clock className="w-3 h-3" />
        <span>{login.label}</span>
      </span>
    );
  }
  return (
    <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 border border-emerald-100 text-emerald-700">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <div className="flex flex-col text-right leading-tight">
        <span className="text-[11px] font-bold">{login.label}</span>
        <span className="text-[10px] text-emerald-600 font-mono" dir="ltr">
          {login.detail}
        </span>
      </div>
    </div>
  );
}

function UserIdentity({ user, onCopyUsername }) {
  const showRealEmail = user.email && !isSyntheticLocalEmail(user.email);
  const initial = user.name?.trim()?.charAt(0) || "م";

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        className={`w-10 h-10 rounded-xl font-black flex items-center justify-center text-sm shrink-0 shadow-xs ${
          user.role?.isSystem
            ? "bg-gradient-to-br from-purple-100 to-indigo-100 text-purple-800 border border-purple-200/70"
            : "bg-gradient-to-br from-blue-100 to-sky-100 text-blue-800 border border-blue-200/70"
        }`}
      >
        {initial}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-slate-900 truncate">{user.name}</p>
        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
          {user.username && (
            <button
              type="button"
              onClick={() => onCopyUsername(user.username)}
              title="انقر لنسخ اسم المستخدم"
              className="inline-flex items-center gap-1 text-[11px] font-mono font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded-md transition-colors cursor-pointer"
              dir="ltr"
            >
              <span>@{user.username}</span>
              <Copy className="w-2.5 h-2.5 opacity-70" />
            </button>
          )}
          {showRealEmail && (
            <span
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-mono truncate max-w-[200px]"
              dir="ltr"
              title={user.email}
            >
              <Mail className="w-3 h-3 shrink-0" />
              <span className="truncate">{user.email}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusButton({ user, currentUserId, onToggleStatus, fullWidth = false }) {
  const isSelf = user._id === currentUserId;
  return (
    <button
      type="button"
      onClick={() => onToggleStatus(user)}
      disabled={isSelf}
      title={isSelf ? "لا يمكنك تعطيل حسابك الحالي" : "تبديل حالة الحساب"}
      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        fullWidth ? "w-full py-1.5" : ""
      } ${
        user.isActive
          ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
          : "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
      }`}
    >
      {user.isActive ? (
        <>
          <UserCheck className="w-3.5 h-3.5" />
          <span>نشط</span>
        </>
      ) : (
        <>
          <UserX className="w-3.5 h-3.5" />
          <span>معطل</span>
        </>
      )}
    </button>
  );
}

function SubjectPills({ subjects }) {
  if (!subjects || subjects.length === 0) {
    return (
      <span className="text-slate-400 text-xs italic">لا توجد مواد مسندة</span>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {subjects.map((s) => (
        <span
          key={s._id || s}
          className="px-2 py-0.5 rounded-md text-[11px] font-bold text-white shadow-2xs"
          style={{ backgroundColor: s.color || "#3b82f6" }}
        >
          {s.name || "مادة"}
        </span>
      ))}
    </div>
  );
}

export default function UsersTableAndCards({
  users,
  loading,
  currentUserId,
  page,
  totalPages,
  totalCount,
  limit,
  hasActiveFilters,
  onToggleStatus,
  onEdit,
  onResetPassword,
  onDelete,
  onCopyUsername,
  onPageChange,
  onLimitChange,
  onClearFilters,
  onOpenAdd,
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      {/* Empty State */}
      {!loading && users.length === 0 ? (
        <div className="px-6 py-14 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
            <Users className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-extrabold text-slate-800">
              {hasActiveFilters
                ? "لا يوجد مستخدمون مطابقون لنتائج البحث"
                : "لا يوجد مستخدمون مضافون بعد"}
            </p>
            <p className="text-xs text-slate-500">
              {hasActiveFilters
                ? "جرب تعديل كلمات البحث أو مسح الفلاتر لعرض جميع الحسابات."
                : "ابدأ بإضافة حساب معلم وتعيين جدوله الأسبوعي مباشرة."}
            </p>
          </div>
          <div className="pt-2 flex items-center justify-center gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                <FilterX className="w-4 h-4" />
                <span>مسح جميع الفلاتر</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAdd}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>إضافة مستخدم جديد</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Cards View (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </div>
                    <Skeleton className="h-8 w-full rounded-xl" />
                  </div>
                ))
              : users.map((u) => {
                  const isSelf = u._id === currentUserId;
                  return (
                    <div
                      key={u._id}
                      className="p-4 space-y-3 bg-white hover:bg-slate-50/50 transition-colors"
                    >
                      {/* Top row: identity + status */}
                      <div className="flex items-start justify-between gap-2">
                        <UserIdentity user={u} onCopyUsername={onCopyUsername} />
                        <StatusButton
                          user={u}
                          currentUserId={currentUserId}
                          onToggleStatus={onToggleStatus}
                        />
                      </div>

                      {/* Middle meta: Role & Last login */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <Badge variant={u.role?.isSystem ? "purple" : "info"}>
                          {u.role?.name || "مستخدم"}
                        </Badge>
                        <LastLoginBadge user={u} />
                      </div>

                      {/* Subjects */}
                      <div className="bg-slate-50/80 border border-slate-100 rounded-xl p-2.5">
                        <p className="text-[11px] font-bold text-slate-500 mb-1.5">
                          المواد المسندة:
                        </p>
                        <SubjectPills subjects={u.subjects} />
                      </div>

                      {/* Touch-friendly Actions Grid */}
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {!u.role?.isSystem && (
                          <Link
                            href={withSectionPath(`/dashboard/admin/teacher-timetables?teacherId=${u._id}`)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors"
                          >
                            <CalendarDays className="w-3.5 h-3.5" />
                            <span>جدول المعلم</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => onEdit(u)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onResetPassword(u)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>كلمة المرور</span>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => onDelete(u)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-right">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-100 text-xs text-slate-600 font-extrabold">
                  <th className="px-5 py-3.5">المستخدم</th>
                  <th className="px-5 py-3.5">الدور الوظيفي</th>
                  <th className="px-5 py-3.5">المواد المسندة</th>
                  <th className="px-5 py-3.5 text-center">الحالة</th>
                  <th className="px-5 py-3.5 text-center">آخر دخول</th>
                  <th className="px-5 py-3.5 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading
                  ? Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={6} className="px-5 py-4">
                          <Skeleton className="h-9 w-full rounded-xl" />
                        </td>
                      </tr>
                    ))
                  : users.map((u) => {
                      const isSelf = u._id === currentUserId;
                      return (
                        <tr
                          key={u._id}
                          className="hover:bg-blue-50/35 transition-colors"
                        >
                          <td className="px-5 py-3.5">
                            <UserIdentity
                              user={u}
                              onCopyUsername={onCopyUsername}
                            />
                          </td>

                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <Badge variant={u.role?.isSystem ? "purple" : "info"}>
                              {u.role?.name || "مستخدم"}
                            </Badge>
                          </td>

                          <td className="px-5 py-3.5 max-w-xs">
                            <SubjectPills subjects={u.subjects} />
                          </td>

                          <td className="px-5 py-3.5 text-center whitespace-nowrap">
                            <StatusButton
                              user={u}
                              currentUserId={currentUserId}
                              onToggleStatus={onToggleStatus}
                            />
                          </td>

                          <td className="px-5 py-3.5 text-center whitespace-nowrap">
                            <LastLoginBadge user={u} />
                          </td>

                          <td className="px-5 py-3.5 text-center whitespace-nowrap">
                            <div className="inline-flex items-center justify-center gap-1">
                              {!u.role?.isSystem && (
                                <Link
                                  href={withSectionPath(`/dashboard/admin/teacher-timetables?teacherId=${u._id}`)}
                                  className="p-2 rounded-xl text-emerald-600 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-colors"
                                  title="تعيين أو تعديل جدول المعلم"
                                  aria-label="تعيين أو تعديل جدول المعلم"
                                >
                                  <CalendarDays className="w-4 h-4" />
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={() => onEdit(u)}
                                className="p-2 rounded-xl text-blue-600 hover:bg-blue-50 border border-transparent hover:border-blue-200 transition-colors cursor-pointer"
                                title="تعديل البيانات"
                                aria-label="تعديل البيانات"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onResetPassword(u)}
                                className="p-2 rounded-xl text-amber-600 hover:bg-amber-50 border border-transparent hover:border-amber-200 transition-colors cursor-pointer"
                                title="إعادة تعيين كلمة المرور"
                                aria-label="إعادة تعيين كلمة المرور"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => onDelete(u)}
                                  className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                                  title="حذف المستخدم"
                                  aria-label="حذف المستخدم"
                                >
                                  <Trash2 className="w-4 h-4" />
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
        </>
      )}

      {/* Pagination Controls */}
      <div className="px-4 sm:px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center justify-center gap-2 text-slate-600 font-semibold">
          <span>عرض</span>
          <select
            value={limit}
            onChange={(e) => {
              const val =
                e.target.value === "all" ? "all" : Number(e.target.value);
              onLimitChange(val);
            }}
            className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value="all">الكل</option>
          </select>
          <span>
            مستخدم • الإجمالي:{" "}
            <strong className="text-slate-900">{totalCount}</strong>
          </span>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center gap-2 w-full sm:w-auto justify-center">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(page - 1, 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              <span>السابقة</span>
            </button>

            <div className="flex items-center gap-1 font-bold text-slate-700 px-1">
              <span>صفحة</span>
              <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-md font-black">
                {page}
              </span>
              <span>من {totalPages}</span>
            </div>

            <button
              type="button"
              onClick={() => onPageChange(Math.min(page + 1, totalPages))}
              disabled={page >= totalPages}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
            >
              <span>التالية</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
