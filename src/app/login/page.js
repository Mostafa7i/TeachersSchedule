"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  Eye,
  EyeOff,
  Lock,
  User,
  AlertCircle,
  Clock,
  RefreshCw,
  Copy,
  Check,
  KeyRound,
  ArrowLeftRight,
  Globe,
  GraduationCap,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import TeacherOnboardingModal from "@/components/auth/TeacherOnboardingModal";
import {
  SECTIONS_META,
  SCHOOL_SECTIONS,
  DEFAULT_SECTION,
  getActiveSection,
  setActiveSectionCookie,
  withSectionPath,
} from "@/lib/sections";

function detectInAppBrowser() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line\/|Snapchat|; wv\)/i.test(
    ua,
  );
}

const SECTION_THEMES = {
  ebtday: {
    pageBg: "from-emerald-950 via-teal-950 to-slate-950",
    orbTop: "bg-emerald-500/20",
    orbBottom: "bg-teal-400/20",
    heroPill: "bg-emerald-500/20 border-emerald-400/40 text-emerald-200",
    cardBanner: "bg-emerald-50 border-emerald-200 text-emerald-900",
    cardBannerSub: "text-emerald-700",
    activeTab: "bg-emerald-600 text-white shadow-sm",
    submitBtn: "bg-emerald-600 hover:bg-emerald-700",
    stageNum: "المرحلة الابتدائية",
  },
  middle: {
    pageBg: "from-slate-950 via-blue-950 to-indigo-950",
    orbTop: "bg-blue-600/20",
    orbBottom: "bg-indigo-500/20",
    heroPill: "bg-blue-500/20 border-blue-400/40 text-blue-200",
    cardBanner: "bg-blue-50 border-blue-200 text-blue-900",
    cardBannerSub: "text-blue-700",
    activeTab: "bg-blue-600 text-white shadow-sm",
    submitBtn: "bg-blue-700 hover:bg-blue-800",
    stageNum: "المرحلة المتوسطة",
  },
  thanawy: {
    pageBg: "from-slate-950 via-purple-950 to-indigo-950",
    orbTop: "bg-purple-600/20",
    orbBottom: "bg-violet-500/20",
    heroPill: "bg-purple-500/20 border-purple-400/40 text-purple-200",
    cardBanner: "bg-purple-50 border-purple-200 text-purple-900",
    cardBannerSub: "text-purple-700",
    activeTab: "bg-purple-600 text-white shadow-sm",
    submitBtn: "bg-purple-700 hover:bg-purple-800",
    stageNum: "المرحلة الثانوية",
  },
  platform: {
    pageBg: "from-slate-950 via-zinc-900 to-slate-950",
    orbTop: "bg-amber-500/20",
    orbBottom: "bg-orange-500/15",
    heroPill: "bg-amber-500/20 border-amber-400/40 text-amber-200",
    cardBanner: "bg-amber-50 border-amber-200 text-amber-950",
    cardBannerSub: "text-amber-800",
    activeTab: "bg-slate-900 text-white shadow-sm",
    submitBtn: "bg-slate-900 hover:bg-slate-800",
    stageNum: "الإدارة العليا لجميع الأقسام",
  },
};

export default function LoginPage() {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleStatusText, setGoogleStatusText] = useState("");
  const [gsiReady, setGsiReady] = useState(false);
  const [inlineError, setInlineError] = useState("");
  const [wrongSectionInfo, setWrongSectionInfo] = useState(null);
  const [pendingGooglePayload, setPendingGooglePayload] = useState(null);
  const [inAppBrowser] = useState(() => detectInAppBrowser());
  const [copiedLink, setCopiedLink] = useState(false);

  const pathname = usePathname();
  const [activeSection, setActiveSection] = useState(DEFAULT_SECTION);
  useEffect(() => {
    Promise.resolve().then(() => {
      setActiveSection(getActiveSection(pathname));
    });
  }, [pathname]);
  const sectionMeta = SECTIONS_META[activeSection] || SECTIONS_META.middle;
  const theme = SECTION_THEMES[activeSection] || SECTION_THEMES.middle;

  const [loginTab, setLoginTab] = useState(
    activeSection === "platform" ? "credentials" : "google",
  ); // "google" | "credentials"
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [credentialsLoading, setCredentialsLoading] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const tokenClientRef = useRef(null);

  const { user, loading: authLoading, login, googleLogin } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const resolvePostLoginRoute = useCallback(
    (targetUser) => {
      if (targetUser?.isPlatformAdmin) {
        if (activeSection === "platform" || pathname === "/login") {
          return "/platform";
        }
        return withSectionPath("/dashboard/admin", activeSection);
      }
      const userSection = targetUser?.section || activeSection;
      if (targetUser?.role?.isSystem) {
        return withSectionPath("/dashboard/admin", userSection);
      }
      if (targetUser?.isProfileComplete) {
        return withSectionPath("/dashboard/teacher", userSection);
      }
      return withSectionPath("/complete-profile", userSection);
    },
    [activeSection, pathname],
  );

  // Auto-redirect already-authenticated users (keeps teachers logged in seamlessly)
  useEffect(() => {
    if (authLoading || !user || showOnboarding) return;
    router.replace(resolvePostLoginRoute(user));
  }, [authLoading, user, showOnboarding, router, resolvePostLoginRoute]);

  const handleGoogleAuthSuccess = useCallback(
    async (payload) => {
      setGoogleLoading(true);
      setGoogleStatusText("جاري تأكيد الحساب وتجهيز لوحتك...");
      setInlineError("");
      setWrongSectionInfo(null);
      try {
        const loggedUser = await googleLogin(payload);
        setPendingGooglePayload(null);

        if (!loggedUser.isProfileComplete && !loggedUser.role?.isSystem) {
          setShowOnboarding(true);
        } else {
          toast.success(`مرحباً أ. ${loggedUser.name} 👋`);
          router.replace(resolvePostLoginRoute(loggedUser));
        }
      } catch (err) {
        const data = err.response?.data;
        const msg =
          data?.message ||
          err.userMessage ||
          "فشل تسجيل الدخول بحساب Google، يرجى المحاولة مرة أخرى";
        setInlineError(msg);
        if (data?.wrongSection) {
          setWrongSectionInfo(data);
          if (data?.canCreateInNewSection) {
            setPendingGooglePayload(payload);
          }
        }
        toast.error(msg);
      } finally {
        setGoogleLoading(false);
        setGoogleStatusText("");
      }
    },
    [googleLogin, router, toast, resolvePostLoginRoute],
  );

  const initGoogleClient = useCallback(() => {
    const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
    if (
      !googleClientId ||
      googleClientId.includes("placeholder") ||
      !window.google?.accounts?.oauth2
    ) {
      return false;
    }

    try {
      tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: "email profile openid",
        callback: async (tokenResponse) => {
          if (tokenResponse?.error) {
            setGoogleLoading(false);
            setGoogleStatusText("");
            const msg = "تم إلغاء تسجيل الدخول بحساب Google";
            setInlineError(msg);
            toast.error(msg);
            return;
          }

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);

          try {
            setGoogleLoading(true);
            setGoogleStatusText("جاري جلب بيانات حساب Google...");
            const res = await fetch(
              "https://www.googleapis.com/oauth2/v3/userinfo",
              {
                headers: {
                  Authorization: `Bearer ${tokenResponse.access_token}`,
                },
                signal: controller.signal,
              },
            );

            if (!res.ok) {
              throw new Error("userinfo request failed");
            }

            const googleUser = await res.json();
            await handleGoogleAuthSuccess({
              email: googleUser.email,
              name: googleUser.name || "معلم",
              avatar: googleUser.picture || "",
              googleId: googleUser.sub,
            });
          } catch (err) {
            const msg =
              err.name === "AbortError"
                ? "انتهت مهلة الاتصال بخدمة Google، يرجى المحاولة مجدداً"
                : "فشل جلب بيانات حساب Google";
            setInlineError(msg);
            toast.error(msg);
            setGoogleLoading(false);
            setGoogleStatusText("");
          } finally {
            clearTimeout(timer);
          }
        },
        error_callback: (err) => {
          setGoogleLoading(false);
          setGoogleStatusText("");
          const msg =
            err?.type === "popup_closed"
              ? "تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية"
              : err?.type === "popup_failed_to_open"
                ? "المتصفح منع فتح نافذة Google — يرجى السماح بالنوافذ المنبثقة أو استخدام Chrome"
                : "تعذر فتح نافذة Google، يرجى المحاولة مرة أخرى";
          setInlineError(msg);
          toast.error(msg);
        },
      });
      setGsiReady(true);
      return true;
    } catch (e) {
      console.error("GSI Init error:", e);
      return false;
    }
  }, [handleGoogleAuthSuccess, toast]);

  // Load Google Identity Services script safely
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (window.google?.accounts?.oauth2) {
      Promise.resolve().then(() => {
        initGoogleClient();
      });
      return;
    }

    const existingScript = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existingScript) {
      const onLoad = () => initGoogleClient();
      existingScript.addEventListener("load", onLoad);
      return () => existingScript.removeEventListener("load", onLoad);
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => initGoogleClient();
    script.onerror = () => {
      setInlineError(
        "تعذر تحميل خدمة Google — تأكد من الاتصال بالإنترنت وأعد المحاولة",
      );
    };
    document.head.appendChild(script);
  }, [initGoogleClient]);

  // Safety watchdog: never allow googleLoading spinner to hang indefinitely
  useEffect(() => {
    if (!googleLoading) return;
    const watchdog = setTimeout(() => {
      setGoogleLoading(false);
      setGoogleStatusText("");
      setInlineError(
        "استغرق تسجيل الدخول وقتاً أطول من المعتاد. إذا أغلقت النافذة أو كنت داخل متصفح تطبيق (مثل واتساب)، افتح الصفحة في Chrome وحاول مجدداً.",
      );
    }, 35000);
    return () => clearTimeout(watchdog);
  }, [googleLoading]);

  const handleTriggerGoogleOAuth = () => {
    setInlineError("");
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";

    if (!clientId || clientId.includes("placeholder")) {
      const msg =
        "خدمة Google OAuth غير مفعلة في إعدادات البيئة (NEXT_PUBLIC_GOOGLE_CLIENT_ID)";
      setInlineError(msg);
      toast.error(msg);
      return;
    }

    if (!tokenClientRef.current) {
      const initialized = initGoogleClient();
      if (!initialized || !tokenClientRef.current) {
        const msg =
          "خدمة Google ما زالت قيد التهيئة أو محجوبة في متصفحك، انتظر لحظة وأعد المحاولة";
        setInlineError(msg);
        toast.error(msg);
        return;
      }
    }

    setGoogleLoading(true);
    setGoogleStatusText("جاري فتح نافذة اختيار حساب Google...");
    try {
      tokenClientRef.current.requestAccessToken({ prompt: "select_account" });
    } catch {
      setGoogleLoading(false);
      setGoogleStatusText("");
      setInlineError("تعذر فتح نافذة Google، حاول فتح الموقع في متصفح Chrome");
    }
  };

  const handleCopyCurrentUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      toast.success("تم نسخ الرابط — الصقه في متصفح Chrome أو Safari");
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.error("تعذر نسخ الرابط تلقائياً");
    }
  };

  // Username / Email + Password login (works for both Teachers and Admins)
  const handleCredentialsSubmit = async (e) => {
    e.preventDefault();
    setInlineError("");
    setWrongSectionInfo(null);
    if (!identifier.trim() || !password) {
      toast.error("يرجى إدخال اسم المستخدم أو البريد وكلمة المرور");
      return;
    }
    setCredentialsLoading(true);
    try {
      const loggedUser = await login(
        identifier.trim().toLowerCase(),
        password.trim(),
      );
      toast.success(`مرحباً ${loggedUser.name} 👋`);
      router.replace(resolvePostLoginRoute(loggedUser));
    } catch (err) {
      const data = err.response?.data;
      const msg =
        data?.message ||
        err.userMessage ||
        "اسم المستخدم أو كلمة المرور غير صحيحة";
      setInlineError(msg);
      if (data?.wrongSection) {
        setWrongSectionInfo(data);
      }
      toast.error(msg);
    } finally {
      setCredentialsLoading(false);
    }
  };

  return (
    <div
      className={`min-h-screen bg-linear-to-br ${theme.pageBg} flex items-center justify-center p-4 sm:p-6 relative overflow-hidden transition-colors duration-300`}
    >
      {/* Section-tinted decorative glow */}
      <div
        className={`absolute -top-32 -right-32 w-80 h-80 rounded-full ${theme.orbTop} blur-3xl pointer-events-none`}
      />
      <div
        className={`absolute -bottom-32 -left-32 w-80 h-80 rounded-full ${theme.orbBottom} blur-3xl pointer-events-none`}
      />

      <div className="w-full max-w-md relative z-10 space-y-5">
        {/* School Logo & Section Hero Title */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white/10 backdrop-blur-md border border-white/15 p-2.5 shadow-2xl mx-auto">
            <Image
              src="/logo.png"
              alt="شعار المدرسة"
              width={80}
              height={80}
              unoptimized
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            نظام إدارة الجداول المدرسية
          </h1>
          <div
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs sm:text-sm font-black shadow-lg ${theme.heroPill}`}
          >
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>بوابة {sectionMeta.label}</span>
          </div>
        </div>

        {/* Main Login Card */}
        <div className="bg-white text-slate-900 rounded-3xl shadow-2xl border border-white/20 p-5 sm:p-7 space-y-4">
          {/* Interactive Section Switcher RIGHT AT THE TOP so teachers never pick the wrong stage */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-500">
              <span>اختر القسم / المرحلة الدراسية:</span>
              <Link
                href="/platform/login"
                onClick={() => setActiveSectionCookie("platform")}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                  activeSection === "platform"
                    ? "bg-amber-100 text-amber-900 font-black"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                }`}
              >
                <Globe className="w-3 h-3" />
                <span>مدير المنصة</span>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1.5 rounded-2xl">
              {SCHOOL_SECTIONS.map((secKey) => {
                const meta = SECTIONS_META[secKey];
                const secTheme = SECTION_THEMES[secKey];
                const isCurrent = activeSection === secKey;
                return (
                  <Link
                    key={secKey}
                    href={`${meta.prefix}/login`}
                    onClick={() => {
                      setActiveSectionCookie(secKey);
                      setInlineError("");
                      setWrongSectionInfo(null);
                    }}
                    className={`py-2 px-2 rounded-xl text-center text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                      isCurrent
                        ? secTheme.activeTab
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isCurrent ? "bg-white" : meta.dotClass
                      }`}
                    />
                    <span>{meta.shortLabel}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Unmistakable Active Section Confirmation Box */}
          <div
            className={`rounded-2xl border p-3 text-center space-y-0.5 ${theme.cardBanner}`}
          >
            <p className="text-xs sm:text-sm font-black">
              أنت تسجل الدخول الآن في: {sectionMeta.label}
            </p>
            <p className={`text-[11px] font-semibold ${theme.cardBannerSub}`}>
              {activeSection === "platform"
                ? "مخصص لمدير المنصة فقط لمتابعة الأقسام الثلاثة"
                : `مخصص لمعلمي وإدارة ${theme.stageNum} — تأكد من اختيار مرحلتك قبل المتابعة`}
            </p>
          </div>

          {/* Login Method Tabs (hide Google option or de-emphasize on platform if desired, keep both clean) */}
          {activeSection !== "platform" && (
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setLoginTab("google");
                  setInlineError("");
                  setWrongSectionInfo(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  loginTab === "google"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                حساب Google
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginTab("credentials");
                  setInlineError("");
                  setWrongSectionInfo(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  loginTab === "credentials"
                    ? "bg-white text-blue-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>اسم المستخدم وكلمة المرور</span>
              </button>
            </div>
          )}

          {/* Inline actionable error box + Wrong Section Auto-Switch CTA */}
          {inlineError && (
            <div
              className={`rounded-2xl p-3.5 text-right space-y-2.5 border text-xs ${
                wrongSectionInfo
                  ? "bg-amber-50 border-amber-300 text-amber-950"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <div className="flex items-start gap-2">
                {wrongSectionInfo ? (
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <p className="font-bold leading-relaxed flex-1">{inlineError}</p>
              </div>

              {wrongSectionInfo?.redirectLoginPath && (
                <div className="space-y-2 pt-1">
                  <Link
                    href={wrongSectionInfo.redirectLoginPath}
                    onClick={() => {
                      setActiveSectionCookie(wrongSectionInfo.wrongSection);
                      setInlineError("");
                      setWrongSectionInfo(null);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>
                      الانتقال لتسجيل الدخول في{" "}
                      {wrongSectionInfo.wrongSectionLabel}
                    </span>
                  </Link>

                  {wrongSectionInfo.canCreateInNewSection &&
                    pendingGooglePayload && (
                      <button
                        type="button"
                        onClick={() =>
                          handleGoogleAuthSuccess({
                            ...pendingGooglePayload,
                            confirmNewSection: true,
                          })
                        }
                        className="w-full py-1.5 px-3 rounded-xl bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px] cursor-pointer transition-colors"
                      >
                        أنا أدرّس في القسمين بالفعل — إنشاء حساب جديد في{" "}
                        {sectionMeta.label}
                      </button>
                    )}
                </div>
              )}
            </div>
          )}

          {/* Existing session check indicator */}
          {authLoading ? (
            <div className="py-4 flex flex-col items-center justify-center gap-2 text-slate-500">
              <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
              <span className="text-xs font-bold">
                جاري التحقق من الجلسة المحفوظة...
              </span>
            </div>
          ) : loginTab === "google" && activeSection !== "platform" ? (
            <div className="space-y-3">
              {/* In-app browser warning (WhatsApp / Facebook / Telegram) */}
              {inAppBrowser && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-right space-y-2">
                  <div className="flex items-start gap-2 text-amber-900 text-xs">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="font-bold leading-relaxed">
                      أنت تفتح المنصة من متصفح داخلي (مثل واتساب). إذا تعلقت نافذة Google افتح الرابط في Chrome أو استخدم الدخول باسم المستخدم وكلمة المرور.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCurrentUrl}
                    className="w-full py-1.5 px-3 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-black inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>تم نسخ الرابط</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ رابط المنصة لفتحه في Chrome</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Primary Google OAuth Button */}
              <button
                type="button"
                onClick={handleTriggerGoogleOAuth}
                disabled={googleLoading}
                className="w-full bg-white hover:bg-slate-50 border-2 border-slate-200 hover:border-blue-600 text-slate-800 hover:text-blue-950 font-black py-3.5 px-5 rounded-2xl transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-3 text-sm sm:text-base cursor-pointer disabled:opacity-65 disabled:cursor-wait group"
              >
                {googleLoading ? (
                  <RefreshCw className="w-5 h-5 text-blue-600 animate-spin shrink-0" />
                ) : (
                  <svg
                    className="w-5 h-5 shrink-0 group-hover:scale-110 transition-transform"
                    viewBox="0 0 24 24"
                  >
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                )}
                <span>
                  {googleLoading
                    ? googleStatusText || "جاري تسجيل الدخول..."
                    : "تسجيل الدخول بحساب Google"}
                </span>
              </button>

              {!gsiReady && !inlineError && (
                <p className="text-[11px] text-center text-slate-400 font-medium">
                  جاري تهيئة زر Google...
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  اسم المستخدم أو البريد الإلكتروني
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="username أو teacher@school.com"
                    required
                    autoComplete="username"
                    className="w-full px-3.5 pl-9 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-bold"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    autoComplete="current-password"
                    className="w-full px-3.5 pl-9 pr-10 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-bold"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                    aria-label={
                      showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4 text-blue-600" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={credentialsLoading}
                className={`w-full py-3 disabled:cursor-not-allowed disabled:opacity-60 ${theme.submitBtn} text-white font-black text-xs sm:text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer`}
              >
                {credentialsLoading && (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                )}
                <span>
                  {credentialsLoading ? "جاري التحقق..." : "تسجيل الدخول"}
                </span>
              </button>
            </form>
          )}
          {/* Subtle 90-day session hint */}
          <div className="flex items-center justify-center gap-1.5 text-slate-500 pt-1 border-t border-slate-100 text-[11px] font-semibold">
            <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>جلسة ممتدة تلقائياً (90 يوماً) — دخول لمرة واحدة</span>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center space-y-1">
          <p className="text-slate-400 text-xs font-medium">
            نظام إدارة الجداول المدرسية &copy; {new Date().getFullYear()}
          </p>
          <p className="text-slate-400/90 text-xs font-semibold">
            تم تطوير المنصة بواسطة: مصطفى محمود عبدالهادي
          </p>
        </div>
      </div>

      {/* Obligatory Post-Login Teacher Onboarding Modal */}
      <TeacherOnboardingModal
        isOpen={showOnboarding}
        onComplete={() => {
          setShowOnboarding(false);
          router.replace(withSectionPath("/dashboard/teacher", activeSection));
        }}
      />
    </div>
  );
}
