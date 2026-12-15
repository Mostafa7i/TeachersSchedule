"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  MessageCircle,
  RefreshCw,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import {
  buildWhatsAppCredentialsMessage,
  generateReadablePassword,
} from "./userHelpers";
import { withSectionPath } from "@/lib/sections";

export function ResetPasswordModal({
  isOpen,
  onClose,
  targetUser,
  newPassword,
  setNewPassword,
  saving,
  onSubmit,
}) {
  const [showPassword, setShowPassword] = useState(true);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`تعيين كلمة مرور جديدة: ${targetUser?.name || ""}`}
      size="sm"
      footer={
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={saving || newPassword.length < 6}
            className="px-5 py-2 text-sm font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {saving ? "جاري التعيين..." : "حفظ كلمة المرور"}
          </button>
        </div>
      }
    >
      <form onSubmit={onSubmit} className="space-y-3">
        <p className="text-xs text-slate-600 leading-relaxed">
          أدخل كلمة المرور الجديدة أو قم بتوليدها تلقائياً، وبعد الحفظ ستظهر لك
          بطاقة نسخ جاهزة لإرسالها للمعلم.
        </p>

        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-amber-600" />
            <span>كلمة المرور الجديدة</span>
          </label>
          <button
            type="button"
            onClick={() => setNewPassword(generateReadablePassword())}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:text-amber-900 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>توليد تلقائي</span>
          </button>
        </div>

        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="6 أحرف على الأقل"
            className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none font-mono font-bold"
            dir="ltr"
            autoComplete="new-password"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors p-1 cursor-pointer"
            aria-label={showPassword ? "إخفاء" : "إظهار"}
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function CredentialsShareModal({
  credentials,
  onClose,
  onCopiedToast,
  onCopyErrorToast,
}) {
  const [copiedFull, setCopiedFull] = useState(false);
  const [copiedField, setCopiedField] = useState("");

  const handleCopyText = async (value, fieldKey) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      onCopiedToast("تم النسخ إلى الحافظة");
      window.setTimeout(() => setCopiedField(""), 1800);
    } catch {
      onCopyErrorToast("تعذر النسخ التلقائي");
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!credentials) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const msg = buildWhatsAppCredentialsMessage({
      name: credentials.name,
      loginId: credentials.loginId,
      password: credentials.password,
      origin,
      section: credentials.section,
    });
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedFull(true);
      onCopiedToast("تم نسخ بيانات الدخول جاهزة للإرسال 📋");
    } catch {
      onCopyErrorToast("تعذر النسخ التلقائي");
    }
  };

  return (
    <Modal
      isOpen={Boolean(credentials)}
      onClose={() => {
        setCopiedFull(false);
        setCopiedField("");
        onClose();
      }}
      title={
        credentials?.isReset
          ? "تم تحديث كلمة المرور — بيانات الدخول"
          : "تم إنشاء الحساب بنجاح — بيانات الدخول"
      }
      size="sm"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between w-full gap-2">
          {credentials?.userId && !credentials?.isSystemRole && (
            <Link
              href={withSectionPath(`/dashboard/admin/teacher-timetables?teacherId=${credentials.userId}`)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl"
            >
              <CalendarDays className="w-4 h-4" />
              <span>تعديل جدول المعلم</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              setCopiedFull(false);
              setCopiedField("");
              onClose();
            }}
            className="px-5 py-2.5 text-xs font-black text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer sm:mr-auto"
          >
            إغلاق
          </button>
        </div>
      }
    >
      {credentials && (
        <div className="space-y-4">
          <p className="text-xs text-slate-600 font-medium leading-relaxed">
            انسخ بيانات الدخول التالية وأرسلها للمستخدم{" "}
            <strong className="text-slate-900">{credentials.name}</strong>{" "}
            ليتمكن من الدخول مباشرة بدون حساب Google:
          </p>

          {credentials.assignedTemplateInfo && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-bold">
              ✅ تم ربط جدول:{" "}
              {credentials.assignedTemplateInfo.templateName} (
              {credentials.assignedTemplateInfo.schedulesCreated} حصة في{" "}
              {credentials.assignedTemplateInfo.weekLabel})
            </div>
          )}

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-bold shrink-0">
                اسم المستخدم:
              </span>
              <button
                type="button"
                onClick={() => handleCopyText(credentials.loginId, "loginId")}
                className="inline-flex items-center gap-1.5 font-mono font-black text-sm text-blue-800 bg-white hover:bg-blue-50 px-2.5 py-1 rounded-lg border border-slate-200 cursor-pointer truncate max-w-[200px]"
                dir="ltr"
              >
                <span className="truncate">{credentials.loginId}</span>
                {copiedField === "loginId" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-bold shrink-0">
                كلمة المرور:
              </span>
              <button
                type="button"
                onClick={() => handleCopyText(credentials.password, "password")}
                className="inline-flex items-center gap-1.5 font-mono font-black text-sm text-emerald-800 bg-white hover:bg-emerald-50 px-2.5 py-1 rounded-lg border border-slate-200 cursor-pointer"
                dir="ltr"
              >
                <span>{credentials.password}</span>
                {copiedField === "password" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-colors cursor-pointer"
          >
            {copiedFull ? (
              <>
                <Check className="w-4 h-4" />
                <span>تم نسخ الرسالة (جاهزة للصق في واتساب)</span>
              </>
            ) : (
              <>
                <MessageCircle className="w-4 h-4" />
                <span>نسخ بيانات الدخول جاهزة للواتساب</span>
              </>
            )}
          </button>
        </div>
      )}
    </Modal>
  );
}
