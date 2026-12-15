"use client";

import { useState, useMemo } from "react";
import {
  CalendarDays,
  Eye,
  EyeOff,
  Info,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import {
  generateReadablePassword,
  generateUsernameFromText,
} from "./userHelpers";

export default function UserFormModal({
  isOpen,
  onClose,
  editingUser,
  saving,
  formData,
  setFormData,
  roles,
  subjects,
  vacantTemplates,
  weeks,
  onTemplateSelect,
  onSubjectToggle,
  onSave,
}) {
  const [showPassword, setShowPassword] = useState(true);
  const [subjectSearch, setSubjectSearch] = useState("");

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter((s) => s.name?.toLowerCase().includes(q));
  }, [subjects, subjectSearch]);

  const selectedTemplate = useMemo(
    () => vacantTemplates.find((t) => t._id === formData.templateId) || null,
    [vacantTemplates, formData.templateId],
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        editingUser
          ? `تعديل بيانات: ${editingUser.name}`
          : "إضافة حساب معلم / مستخدم وتعيين جدوله"
      }
      size="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 w-full">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="px-5 py-2.5 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
          >
            {saving
              ? "جاري الحفظ..."
              : editingUser
                ? "حفظ التعديلات"
                : "إنشاء الحساب"}
          </button>
        </div>
      }
    >
      <form onSubmit={onSave} className="space-y-4">
        {/* Vacant Timetable Assignment (Create mode only) */}
        {!editingUser && vacantTemplates.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-emerald-50/90 border border-emerald-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-950">
                <CalendarDays className="w-4 h-4 text-emerald-700" />
                <span>ربط بجدول أسبوعي شاغر (اختياري)</span>
              </label>
              <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                {vacantTemplates.length} متاح
              </span>
            </div>

            <select
              value={formData.templateId}
              onChange={(e) => onTemplateSelect(e.target.value)}
              className="w-full px-3 py-2 text-xs font-bold bg-white border border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            >
              <option value="">-- بدون ربط بجدول شاغر الآن --</option>
              {vacantTemplates.map((tpl) => (
                <option key={tpl._id} value={tpl._id}>
                  {tpl.name} ({tpl.entries?.length || 0} حصة)
                </option>
              ))}
            </select>

            {selectedTemplate && weeks.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-0.5">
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

        {/* Full Name */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            الاسم الكامل <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            placeholder="مثال: أحمد محمد علي"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        {/* Username & Optional Email */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-700">
                اسم المستخدم (Username)
              </label>
              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    username: generateUsernameFromText(prev.name),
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
              value={formData.username}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  username: e.target.value.replace(/\s+/g, ""),
                })
              }
              placeholder="ahmed.ali"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
              dir="ltr"
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              البريد الإلكتروني{" "}
              <span className="text-[11px] font-normal text-slate-400">
                (اختياري)
              </span>
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) =>
                setFormData({ ...formData, email: e.target.value })
              }
              placeholder="teacher@school.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
              dir="ltr"
              autoComplete={editingUser ? "username" : "email"}
            />
          </div>
        </div>

        {/* Password (Create mode only) */}
        {!editingUser && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700">
                كلمة المرور <span className="text-rose-500">*</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    password: generateReadablePassword(),
                  }))
                }
                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>توليد كلمة مرور</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                required
                placeholder="6 أحرف على الأقل"
                className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                dir="ltr"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors p-1 cursor-pointer"
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span>
                يدخل المعلم بهذه البيانات مباشرة من صفحة الدخول بدون حساب Google.
              </span>
            </p>
          </div>
        )}

        {/* Role & Active Status */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              الدور الوظيفي <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              required
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">-- اختر الدور --</option>
              {roles.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name} {r.isSystem ? "(نظام)" : ""}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <span className="text-xs font-bold text-slate-700">
              حالة الحساب نشط
            </span>
            <input
              type="checkbox"
              checked={Boolean(formData.isActive)}
              onChange={(e) =>
                setFormData({ ...formData, isActive: e.target.checked })
              }
              className="w-4 h-4 rounded text-blue-600 cursor-pointer"
            />
          </label>
        </div>

        {/* Subjects Picker */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700">
              المواد الدراسية المسندة ({formData.subjects.length})
            </label>
            {formData.subjects.length > 0 && (
              <button
                type="button"
                onClick={() => setFormData({ ...formData, subjects: [] })}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
              >
                مسح التحديد
              </button>
            )}
          </div>

          {subjects.length > 6 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={subjectSearch}
                onChange={(e) => setSubjectSearch(e.target.value)}
                placeholder="تصفية المواد..."
                className="w-full pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200">
            {filteredSubjects.length === 0 ? (
              <p className="col-span-full text-center text-xs text-slate-400 py-3">
                لا توجد مواد مطابقة
              </p>
            ) : (
              filteredSubjects.map((subj) => {
                const checked = formData.subjects.includes(subj._id);
                return (
                  <label
                    key={subj._id}
                    className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer text-xs font-semibold transition-all ${
                      checked
                        ? "bg-blue-100 text-blue-900 border border-blue-300"
                        : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onSubjectToggle(subj._id)}
                      className="rounded text-blue-600 shrink-0"
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: subj.color || "#3b82f6" }}
                    />
                    <span className="truncate">{subj.name}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
