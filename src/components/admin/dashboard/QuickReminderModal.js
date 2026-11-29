"use client";

import { useState } from "react";
import { Bell, Megaphone, Send } from "lucide-react";
import Modal from "@/components/ui/Modal";

function getInitialFields(mode, teacherItem, weekLabel) {
  if (mode === "bulk") {
    return {
      title: `تنبيه عاجل: إكمال الخطة الأسبوعية للدروس (${weekLabel})`,
      message: `السادة المعلمين الأفاضل، يُرجى سرعة استكمال بيانات الدروس المطلوبة للحصص المتبقية في خطة ${weekLabel} قبل نهاية دوام اليوم ليتسنى اعتمادها.`,
    };
  }
  const teacherName = teacherItem?.teacher?.name || "المعلم";
  const missingCount =
    teacherItem?.missingSlotsCount || teacherItem?.missingLessonCount || 0;
  return {
    title: `تنبيه: إكمال الخطة الأسبوعية للدروس (${weekLabel})`,
    message: `الأستاذ الفاضل / ${teacherName}، نود تذكيرك بضرورة استكمال بيانات الدروس المطلوبة للحصص المسندة إليك (${missingCount} حصة بحاجة لإكمال) في خطة ${weekLabel}.`,
  };
}

function ReminderFormContent({
  mode,
  teacherItem,
  weekLabel,
  incompleteCount,
  onClose,
  onSend,
}) {
  const initial = getInitialFields(mode, teacherItem, weekLabel);
  const [title, setTitle] = useState(initial.title);
  const [message, setMessage] = useState(initial.message);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      await onSend({ title: title.trim(), message: message.trim() });
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div
        className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
          mode === "bulk"
            ? "bg-amber-50 border-amber-200 text-amber-800"
            : "bg-blue-50 border-blue-200 text-blue-800"
        }`}
      >
        {mode === "bulk" ? (
          <Megaphone className="w-4 h-4 shrink-0" />
        ) : (
          <Bell className="w-4 h-4 shrink-0" />
        )}
        <span className="font-semibold">
          {mode === "bulk"
            ? `سيتم إرسال إشعار فوري لجميع المعلمين غير المكتملين (${incompleteCount}) في خطة ${weekLabel}.`
            : "سيصل التنبيه مباشرة إلى جرس الإشعارات في حساب المعلم."}
        </span>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1.5">
          عنوان التنبيه
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1.5">
          نص الرسالة
        </label>
        <textarea
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none resize-none"
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
        >
          إلغاء
        </button>
        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{sending ? "جاري الإرسال..." : "إرسال التنبيه"}</span>
        </button>
      </div>
    </form>
  );
}

export default function QuickReminderModal({
  isOpen,
  onClose,
  mode = "single", // "single" | "bulk"
  teacherItem = null,
  weekLabel = "الأسبوع الحالي",
  incompleteCount = 0,
  onSend,
}) {
  const formKey = `${mode}-${teacherItem?.teacher?._id || "bulk"}-${weekLabel}`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        mode === "bulk"
          ? `تنبيه جماعي للمتأخرين (${incompleteCount} معلم)`
          : `إرسال تنبيه إلى: ${teacherItem?.teacher?.name || "المعلم"}`
      }
      size="md"
    >
      {isOpen && (
        <ReminderFormContent
          key={formKey}
          mode={mode}
          teacherItem={teacherItem}
          weekLabel={weekLabel}
          incompleteCount={incompleteCount}
          onClose={onClose}
          onSend={onSend}
        />
      )}
    </Modal>
  );
}
