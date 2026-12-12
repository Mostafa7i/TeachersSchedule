"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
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
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import TeacherOnboardingModal from "@/components/auth/TeacherOnboardingModal";

function detectInAppBrowser() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line\/|Snapchat|; wv\)/i.test(
    ua,
  );
}

export default function LoginPage() {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleStatusText, setGoogleStatusText] = useState("");
  const [gsiReady, setGsiReady] = useState(false);
  const [inlineError, setInlineError] = useState("");
  const [inAppBrowser] = useState(() => detectInAppBrowser());
  const [copiedLink, setCopiedLink] = useState(false);

  const [loginTab, setLoginTab] = useState("google"); // "google" | "credentials"
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [credentialsLoading, setCredentialsLoading] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const tokenClientRef = useRef(null);

  const { user, loading: authLoading, login, googleLogin } = useAuth();
  const toast = useToast();
  const router = useRouter();

  // Auto-redirect already-authenticated users (keeps teachers logged in seamlessly)
  useEffect(() => {
    if (authLoading || !user || showOnboarding) return;
    if (user.role?.isSystem) {
      router.replace("/dashboard/admin");
    } else if (user.isProfileComplete) {
      router.replace("/dashboard/teacher");
    } else {
      router.replace("/complete-profile");
    }
  }, [authLoading, user, showOnboarding, router]);

  const handleGoogleAuthSuccess = useCallback(
    async (payload) => {
      setGoogleLoading(true);
      setGoogleStatusText("جاري تأكيد الحساب وتجهيز لوحتك...");
      setInlineError("");
      try {
        const loggedUser = await googleLogin(payload);

        if (!loggedUser.isProfileComplete && !loggedUser.role?.isSystem) {
          setShowOnboarding(true);
        } else {
          toast.success(`مرحباً أ. ${loggedUser.name} 👋`);
          const isAdmin = loggedUser.role?.isSystem === true;
          router.replace(isAdmin ? "/dashboard/admin" : "/dashboard/teacher");
        }
      } catch (err) {
        const msg =
          err.response?.data?.message ||
          err.userMessage ||
          "فشل تسجيل الدخول بحساب Google، يرجى المحاولة مرة أخرى";
        setInlineError(msg);
        toast.error(msg);
      } finally {
        setGoogleLoading(false);
        setGoogleStatusText("");
      }
    },
    [googleLogin, router, toast],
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
      router.replace(
        loggedUser.role?.isSystem ? "/dashboard/admin" : "/dashboard/teacher",
      );
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.userMessage ||
        "اسم المستخدم أو كلمة المرور غير صحيحة";
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setCredentialsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-slate-950 via-blue-950 to-indigo-950 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Subtle decorative glow */}
      <div className="absolute -top-32 -right-32 w-80 h-80 rounded-full bg-blue-600/20 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-80 h-80 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10 space-y-5">
        {/* School Logo & Title */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-3xl bg-white/10 backdrop-blur-md border border-white/15 p-2.5 shadow-2xl mx-auto">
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
          <p className="text-blue-200/90 text-xs sm:text-sm font-medium">
            بوابة تسجيل الدخول الموحد للمعلمين والإدارة
          </p>
        </div>

        {/* Main Login Card */}
        <div className="bg-white text-slate-900 rounded-3xl shadow-2xl border border-white/20 p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1.5">
            <h2 className="text-xl font-black text-slate-900">تسجيل الدخول</h2>
            <p className="text-xs text-slate-500 font-medium leading-relaxed">
              اختر طريقة الدخول المناسبة بحساب Google أو باسم المستخدم وكلمة المرور
            </p>
          </div>

          {/* 90-day session pill */}
          <div className="flex items-center justify-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-2xl text-[11px] font-bold">
            <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>جلسة ممتدة تلقائياً (90 يوماً) — دخول لمرة واحدة</span>
          </div>

          {/* Login Method Tabs */}
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setLoginTab("google");
                setInlineError("");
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

          {/* Inline actionable error box */}
          {inlineError && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 text-right flex items-start gap-2 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <p className="font-bold leading-relaxed flex-1">{inlineError}</p>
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
          ) : loginTab === "google" ? (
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
                className="w-full py-3 disabled:cursor-not-allowed disabled:opacity-60 bg-blue-700 hover:bg-blue-800 text-white font-black text-xs sm:text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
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
          router.replace("/dashboard/teacher");
        }}
      />
    </div>
  );
}
