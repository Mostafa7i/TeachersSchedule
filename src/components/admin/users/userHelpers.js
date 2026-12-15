import { getActiveSection, withSectionPath } from "@/lib/sections";

export function generateReadablePassword(length = 8) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function generateUsernameFromText(name) {
  const map = {
    أ: "a",
    إ: "a",
    آ: "a",
    ا: "a",
    ب: "b",
    ت: "t",
    ث: "th",
    ج: "g",
    ح: "h",
    خ: "kh",
    د: "d",
    ذ: "z",
    ر: "r",
    ز: "z",
    س: "s",
    ش: "sh",
    ص: "s",
    ض: "d",
    ط: "t",
    ظ: "z",
    ع: "a",
    غ: "gh",
    ف: "f",
    ق: "q",
    ك: "k",
    ل: "l",
    م: "m",
    ن: "n",
    ه: "h",
    ة: "a",
    و: "w",
    ي: "y",
    ى: "a",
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
  return base && base.length >= 2
    ? `${base}${suffix}`
    : `teacher${Math.floor(100 + Math.random() * 899)}`;
}

export function isSyntheticLocalEmail(email) {
  return Boolean(email && String(email).toLowerCase().endsWith("@teacher.local"));
}

export function getLastLoginValue(user) {
  return (
    user?.lastLogin ??
    user?.lastLoginAt ??
    user?.last_login ??
    user?.lastSeenAt ??
    user?.lastSeen ??
    null
  );
}

export function formatLastLogin(user) {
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
}

export function buildWhatsAppCredentialsMessage({ name, loginId, password, origin, section }) {
  const loginPath = withSectionPath("/login", section || getActiveSection());
  const loginUrl = origin ? `${origin}${loginPath}` : loginPath;
  return [
    `مرحباً أ. ${name}`,
    "بيانات دخولك إلى منصة الخطط والجداول الأسبوعية:",
    `🔗 رابط الدخول: ${loginUrl}`,
    `👤 اسم المستخدم: ${loginId}`,
    `🔑 كلمة المرور: ${password}`,
  ].join("\n");
}
