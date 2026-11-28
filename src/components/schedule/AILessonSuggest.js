"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { aiService } from "@/services/ai.service";
import {
  Sparkles,
  X,
  Check,
  Loader2,
  BookOpen,
  PenLine,
  Target,
  MessageSquare,
} from "lucide-react";

/* ───────────────────────── Helpers ───────────────────────── */

const FIELDS = [
  { key: "lessonTitle", label: "عنوان الدرس", Icon: BookOpen },
  { key: "homework", label: "الواجب المنزلي", Icon: PenLine },
  { key: "activities", label: "الأنشطة", Icon: Target },
  { key: "notes", label: "الملاحظات", Icon: MessageSquare },
];

// Tailwind يحتاج أسماء الكلاسات كاملة (لا تُبنى ديناميكياً)
const TONES = {
  emerald: {
    box: "border-emerald-200 bg-emerald-50/50",
    title: "text-emerald-800",
    badge: "bg-emerald-100 text-emerald-700",
    item: "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100 hover:border-emerald-400",
    divider: "border-emerald-200/60",
  },
  blue: {
    box: "border-blue-200 bg-blue-50/40",
    title: "text-blue-800",
    badge: "bg-blue-100 text-blue-700",
    item: "bg-white border-blue-200 text-blue-900 hover:bg-blue-50 hover:border-blue-400",
    divider: "border-blue-200/60",
  },
};

const getId = (v) =>
  String(v && typeof v === "object" ? v._id ?? "" : v ?? "");

/** يستخرج الفئة الدراسية من اسم الفصل: "ثاني أول" → "ثاني" */
function getClassCategory(className) {
  return String(className || "")
    .trim()
    .split(/\s+/)[0]
    .replace(/[\u064B-\u065F\u0640]/g, "") // التشكيل والتطويل
    .replace(/^ال/, "");
}

/** إزالة التكرار مع الحفاظ على النص الأصلي */
function unique(arr) {
  const seen = new Set();
  return arr.filter((v) => {
    const k = v.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const cleanList = (list) =>
  unique(
    (Array.isArray(list) ? list : [])
      .filter((v) => typeof v === "string")
      .map((v) => v.trim())
  );

const hasAny = (obj) => Boolean(obj) && Object.keys(obj).length > 0;

/* ───────────────────────── Main component ───────────────────────── */

/**
 * @param cell          جدول الحصة الحالية
 * @param onApply       (scheduleId, field, value) => void
 * @param peerSchedules كل حصص الأسبوع الحالي
 */
export default function AILessonSuggest({ cell, onApply, peerSchedules = [] }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState(null);
  const [error, setError] = useState("");
  const [appliedKey, setAppliedKey] = useState(null);
  const [mounted, setMounted] = useState(false);

  const triggerRef = useRef(null);
  const closeRef = useRef(null);
  const requestRef = useRef(0); // لتجاهل الردود القديمة
  const appliedTimer = useRef(null);

  const cellId = cell?._id;

  useEffect(() => setMounted(true), []);

  // تنظيف المؤقت عند الإزالة
  useEffect(() => () => clearTimeout(appliedTimer.current), []);

  // عند تغيّر الحصة: امسح الحالة القديمة وتجاهل أي طلب جارٍ
  useEffect(() => {
    requestRef.current += 1;
    setSuggestions(null);
    setError("");
    setLoading(false);
    setOpen(false);
  }, [cellId]);

  // Escape + قفل سكرول الصفحة + التركيز + إرجاع التركيز عند الإغلاق
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    const trigger = triggerRef.current;
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [open]);

  /* ── 1. اقتراحات الأسبوع الحالي (نفس المادة ونفس الفئة) ── */
  const currentWeek = useMemo(() => {
    if (!cell || !peerSchedules.length) return null;

    const subjectId = getId(cell.subject);
    const category = getClassCategory(cell.className);
    if (!category) return null;

    const peers = peerSchedules.filter(
      (s) =>
        String(s._id) !== String(cell._id) &&
        getId(s.subject) === subjectId &&
        getClassCategory(s.className) === category
    );
    if (!peers.length) return null;

    const result = {};
    for (const { key } of FIELDS) {
      const vals = cleanList(peers.map((s) => s[key]));
      if (vals.length) result[key] = vals;
    }
    return hasAny(result) ? result : null;
  }, [peerSchedules, cell]);

  /* ── 2. اقتراحات الأسابيع السابقة (بدون ما تكرر اللي فوق) ── */
  const past = useMemo(() => {
    if (!suggestions) return null;
    const result = {};
    for (const { key } of FIELDS) {
      const already = new Set(
        (currentWeek?.[key] || []).map((v) => v.toLowerCase())
      );
      const vals = cleanList(suggestions[key]).filter(
        (v) => !already.has(v.toLowerCase())
      );
      if (vals.length) result[key] = vals;
    }
    return hasAny(result) ? result : null;
  }, [suggestions, currentWeek]);

  const fetchPast = useCallback(async () => {
    if (!cell) return;
    const id = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const res = await aiService.suggestLessonPlan({
        scheduleId: cell._id,
        className: cell.className || "",
        subjectId: getId(cell.subject),
        day: cell.day,
        period: cell.period,
        weekId: getId(cell.week),
      });
      if (id !== requestRef.current) return;
      setSuggestions(res?.data || res || {});
    } catch (err) {
      if (id !== requestRef.current) return;
      setError(
        err?.response?.data?.message ||
          "تعذّر جلب الاقتراحات من الأسابيع السابقة. تحقق من الاتصال وحاول مرة أخرى."
      );
    } finally {
      if (id === requestRef.current) setLoading(false);
    }
  }, [cell]);

  const handleToggle = (e) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (open) return setOpen(false);
    setOpen(true);
    if (!suggestions && !loading) fetchPast();
  };

  const close = (e) => {
    e?.stopPropagation(); // البورتال يمرر الأحداث لأب React
    setOpen(false);
  };

  const apply = (field, value) => {
    onApply?.(cell._id, field, value);
    const key = `${field}:::${value}`;
    setAppliedKey(key);
    clearTimeout(appliedTimer.current);
    appliedTimer.current = setTimeout(() => setAppliedKey(null), 1800);
  };

  // ⚠️ كل الـ hooks فوق — الـ return المبكر لازم يكون بعدها
  if (!cell || !cell._id) return null;

  const subjectName =
    typeof cell.subject === "object" ? cell.subject?.name || "" : cell.subject || "";
  const meta = [
    subjectName,
    cell.className && `فصل ${cell.className}`,
    cell.day && `${cell.day}${cell.period ? ` (حصة ${cell.period})` : ""}`,
  ].filter(Boolean);

  const weeksAnalyzed = suggestions?.classContext?.weeksAnalyzed || 0;
  const nothingToShow =
    !loading && !error && suggestions && !past && !currentWeek;

  return (
    <div className="no-print no-export inline-block">
      {/* زر الفتح */}
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="اقتراحات بناءً على الأسبوع الحالي والأسابيع السابقة"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-black transition-all shadow-xs border cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 ${
          open
            ? "bg-violet-600 text-white border-violet-700 ring-2 ring-violet-300"
            : "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100 hover:border-violet-300"
        }`}
      >
        {loading ? (
          <Loader2 size={13} className="animate-spin" />
        ) : (
          <Sparkles size={13} className={open ? "text-amber-300" : "text-violet-600"} />
        )}
        <span>{open ? "إخفاء" : "اقتراح ذكي"}</span>
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-3 text-right"
            dir="rtl"
            onClick={close}
          >
            <div
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs animate-in fade-in duration-150"
              aria-hidden="true"
            />

            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ai-suggest-title"
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-[420px] max-h-[80vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150"
            >
              {/* الرأس */}
              <div className="bg-linear-to-r from-violet-700 to-indigo-700 px-3.5 py-2.5 text-white flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                    <Sparkles size={15} className="text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <h3 id="ai-suggest-title" className="text-xs font-black truncate">
                      اقتراحات التحضير
                    </h3>
                    {meta.length > 0 && (
                      <p className="text-[10px] text-violet-200 font-bold truncate">
                        {meta.join(" • ")}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={close}
                  aria-label="إغلاق"
                  className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/30 flex items-center justify-center text-white transition cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <X size={15} />
                </button>
              </div>

              {/* المحتوى */}
              <div className="overflow-y-auto flex-1 p-3 space-y-3 overscroll-contain">
                {currentWeek && (
                  <Group
                    tone="emerald"
                    title="🔄 من الأسبوع الحالي"
                    subtitle="فصول نفس المادة والفئة"
                    badge="تطابق مباشر"
                    data={currentWeek}
                    onApply={apply}
                    appliedKey={appliedKey}
                  />
                )}

                {loading && (
                  <div
                    className="p-5 text-center bg-slate-50 rounded-xl border border-slate-200"
                    role="status"
                  >
                    <Loader2 size={22} className="animate-spin text-violet-600 mx-auto mb-1.5" />
                    <p className="text-xs font-bold text-slate-700">
                      جارٍ فحص خطط الأسابيع السابقة...
                    </p>
                  </div>
                )}

                {error && !loading && (
                  <div className="p-3 text-center bg-red-50 rounded-xl border border-red-200" role="alert">
                    <p className="text-xs font-bold text-red-700">{error}</p>
                    <button
                      type="button"
                      onClick={fetchPast}
                      className="mt-2 px-3 py-1 text-xs font-black text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                    >
                      إعادة المحاولة
                    </button>
                  </div>
                )}

                {past && !loading && (
                  <Group
                    tone="blue"
                    title="📚 من الأسابيع السابقة"
                    badge={weeksAnalyzed > 0 ? `${weeksAnalyzed} أسابيع` : null}
                    data={past}
                    onApply={apply}
                    appliedKey={appliedKey}
                  />
                )}

                {nothingToShow && (
                  <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
                    <div className="text-2xl mb-1">📭</div>
                    <p className="text-xs font-bold text-slate-700">
                      لا توجد اقتراحات كافية لهذه المادة بعد
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      ستظهر الاقتراحات بعد تسجيل خطط أسابيع أخرى لنفس المادة.
                    </p>
                  </div>
                )}
              </div>

              {/* التذييل */}
              <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[10px] font-bold text-slate-500">
                  💡 اضغط على أي اقتراح لإدراجه في الحقل
                </span>
                <button
                  type="button"
                  onClick={close}
                  className="px-3.5 py-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-lg transition cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

/* ───────────────────────── Sub components ───────────────────────── */

function Group({ tone, title, subtitle, badge, data, onApply, appliedKey }) {
  const t = TONES[tone];
  return (
    <section className={`p-2.5 rounded-xl border space-y-2.5 ${t.box}`}>
      <header className={`flex items-center justify-between gap-2 border-b pb-1.5 ${t.divider}`}>
        <div className="min-w-0">
          <h4 className={`text-[11px] font-black ${t.title}`}>{title}</h4>
          {subtitle && <p className="text-[10px] text-slate-500 font-bold">{subtitle}</p>}
        </div>
        {badge && (
          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${t.badge}`}>
            {badge}
          </span>
        )}
      </header>

      {FIELDS.map(
        ({ key, label, Icon }) =>
          data[key]?.length > 0 && (
            <SuggestSection
              key={key}
              icon={<Icon size={12} />}
              label={label}
              items={data[key]}
              field={key}
              tone={tone}
              onApply={onApply}
              appliedKey={appliedKey}
            />
          )
      )}
    </section>
  );
}

const INITIAL_VISIBLE = 4;

function SuggestSection({ icon, label, items, field, tone, onApply, appliedKey }) {
  const [expanded, setExpanded] = useState(false);
  const t = TONES[tone];
  const visible = expanded ? items : items.slice(0, INITIAL_VISIBLE);
  const hidden = items.length - INITIAL_VISIBLE;

  return (
    <div className="space-y-1">
      <p className={`text-[10px] font-black flex items-center gap-1 ${t.title}`}>
        {icon}
        <span>{label}</span>
      </p>

      <div className="grid grid-cols-1 gap-1">
        {visible.map((item, idx) => {
          const isApplied = appliedKey === `${field}:::${item}`;
          return (
            <button
              key={`${idx}-${item}`}
              type="button"
              onClick={() => onApply(field, item)}
              title={`تطبيق: ${item}`}
              className={`w-full text-right text-xs font-bold px-2.5 py-1.5 rounded-lg border transition-all flex items-start justify-between gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-violet-500 ${
                isApplied
                  ? "bg-emerald-500 text-white border-emerald-600 ring-1 ring-emerald-300"
                  : t.item
              }`}
            >
              <span className="leading-snug break-words flex-1 min-w-0">{item}</span>
              <span className="shrink-0 flex items-center gap-1 text-[10px] font-black mt-0.5">
                {isApplied ? (
                  <>
                    <Check size={11} strokeWidth={3} />
                    تم الإدراج
                  </>
                ) : (
                  <span className="opacity-60">إدراج</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-[10px] font-black text-violet-700 hover:underline cursor-pointer"
        >
          {expanded ? "عرض أقل" : `عرض ${hidden} اقتراحات أخرى`}
        </button>
      )}
    </div>
  );
}