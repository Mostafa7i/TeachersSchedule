"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Send,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { reportsService } from "@/services/reports.service";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui";
import ReportAttachmentModal from "@/components/reports/ReportAttachmentModal";
import {
  REPORT_CATEGORIES,
  REPORT_STATUS_META,
  formatFileSize,
} from "@/components/reports/reportConstants";

const MAX_FILES = 5;
const MAX_SIZE_BYTES = 6 * 1024 * 1024;

export default function TeacherReportsPage() {
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [reports, setReports] = useState([]);
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    needsRevision: 0,
    pendingRequests: 0,
  });
  const [loading, setLoading] = useState(true);

  // Upload Form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [description, setDescription] = useState("");
  const [requestRef, setRequestRef] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Modals
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchMyReports = useCallback(async () => {
    try {
      setLoading(true);
      const res = await reportsService.getMyReports();
      setReports(res.data?.reports || []);
      setRequests(res.data?.requests || []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch {
      toast.error("تعذر تحميل صفحة التقارير");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchMyReports();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchMyReports]);

  const handleFilesAdded = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const valid = [];
    for (const f of incoming) {
      const isImage = f.type?.startsWith("image/");
      const isPdf =
        f.type === "application/pdf" || f.name?.toLowerCase().endsWith(".pdf");

      if (!isImage && !isPdf) {
        toast.error(`الملف "${f.name}" غير مدعوم — يُسمح بالصور و PDF فقط`);
        continue;
      }
      if (f.size > MAX_SIZE_BYTES) {
        toast.error(`حجم "${f.name}" يتجاوز الحد الأقصى (6 ميجابايت)`);
        continue;
      }
      valid.push({
        file: f,
        id: `${f.name}-${f.size}-${Date.now()}-${Math.random()}`,
        isPdf,
        previewUrl: isImage ? URL.createObjectURL(f) : "",
      });
    }

    setSelectedFiles((prev) => {
      const combined = [...prev, ...valid];
      if (combined.length > MAX_FILES) {
        toast.warning(`الحد الأقصى ${MAX_FILES} ملفات لكل تقرير`);
        return combined.slice(0, MAX_FILES);
      }
      return combined;
    });
  };

  const removeSelectedFile = (id) => {
    setSelectedFiles((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  };

  const handleRespondToRequest = (reqItem) => {
    setRequestRef(reqItem._id);
    setTitle(reqItem.title);
    setCategory(reqItem.category || "GENERAL");
    setDescription("");
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.info(`تم تجهيز النموذج لرفع: ${reqItem.title}`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("يرجى كتابة عنوان التقرير");
      return;
    }
    if (selectedFiles.length === 0) {
      toast.error("يرجى إرفاق صورة أو ملف PDF واحد على الأقل");
      return;
    }

    setSubmitting(true);
    try {
      const res = await reportsService.createReport({
        title: title.trim(),
        description: description.trim(),
        category,
        requestRef: requestRef || undefined,
        files: selectedFiles.map((x) => x.file),
      });
      toast.success(res.message || "تم رفع التقرير بنجاح ✅");
      selectedFiles.forEach((x) => {
        if (x.previewUrl) URL.revokeObjectURL(x.previewUrl);
      });
      setTitle("");
      setDescription("");
      setCategory("GENERAL");
      setRequestRef("");
      setSelectedFiles([]);
      fetchMyReports();
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل رفع التقرير");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await reportsService.deleteReport(deleteTarget._id);
      toast.success("تم حذف التقرير بنجاح");
      setDeleteTarget(null);
      fetchMyReports();
    } catch (err) {
      toast.error(err.response?.data?.message || "تعذر حذف التقرير");
    } finally {
      setDeleting(false);
    }
  };

  const activeRequestObj = requests.find((r) => r._id === requestRef);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto" dir="rtl">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <FileUp className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              رفع التقارير والملفات
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              ارفع التقارير المطلوبة من الإدارة بصيغة صور أو ملفات PDF وتابع
              حالة مراجعتها.
            </p>
          </div>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <p className="text-xs font-bold text-slate-500">طلبات بانتظار الرفع</p>
          <p className="text-2xl font-black text-amber-600 mt-1">
            {loading ? "—" : summary.pendingRequests}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <p className="text-xs font-bold text-slate-500">إجمالي تقاريري</p>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {loading ? "—" : summary.total}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <p className="text-xs font-bold text-slate-500">بانتظار المراجعة</p>
          <p className="text-2xl font-black text-blue-600 mt-1">
            {loading ? "—" : summary.pending}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <p className="text-xs font-bold text-slate-500">معتمدة من المدير</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">
            {loading ? "—" : summary.approved}
          </p>
        </div>
      </div>

      {/* Pending Admin Requests */}
      {!loading && requests.length > 0 && (
        <section className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-950">
            <ClipboardList className="w-5 h-5 text-amber-600" />
            <h2 className="text-sm sm:text-base font-black">
              تقارير مطلوبة من الإدارة ({requests.filter((r) => !r.isSubmitted).length} متبقي)
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {requests.map((reqItem) => (
              <div
                key={reqItem._id}
                className={`rounded-2xl p-3.5 border bg-white flex flex-col justify-between gap-3 ${
                  reqItem.isSubmitted ? "border-emerald-200" : "border-amber-200"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-black text-slate-900">
                      {reqItem.title}
                    </p>
                    {reqItem.isSubmitted ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        تم الرفع
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black shrink-0">
                        <Clock className="w-3 h-3" />
                        مطلوب
                      </span>
                    )}
                  </div>
                  {reqItem.description && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {reqItem.description}
                    </p>
                  )}
                  {reqItem.dueDate && (
                    <p className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 pt-0.5">
                      <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        آخر موعد:{" "}
                        {new Date(reqItem.dueDate).toLocaleDateString("ar-EG")}
                      </span>
                    </p>
                  )}
                </div>

                {!reqItem.isSubmitted && (
                  <button
                    type="button"
                    onClick={() => handleRespondToRequest(reqItem)}
                    className="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black transition-colors cursor-pointer"
                  >
                    رفع هذا التقرير الآن
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Upload Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 className="text-base font-black text-slate-900">
            إرسال تقرير جديد للإدارة
          </h2>
          {activeRequestObj && (
            <div className="inline-flex items-center gap-2 bg-amber-50 text-amber-900 border border-amber-200 px-3 py-1 rounded-full text-xs font-bold">
              <span>رداً على طلب: {activeRequestObj.title}</span>
              <button
                type="button"
                onClick={() => setRequestRef("")}
                className="hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              عنوان التقرير <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="مثال: تقرير درجات الشهر الأول - رياضيات"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              تصنيف التقرير
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
            >
              {Object.entries(REPORT_CATEGORIES).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            ملاحظات أو وصف (اختياري)
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="أضف أي توضيح للمدير حول التقرير المرفق..."
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        {/* Drag & Drop File Zone */}
        <div className="space-y-3">
          <label className="block text-xs font-bold text-slate-700">
            المرفقات (صور أو PDF — حتى {MAX_FILES} ملفات، 6MB للملف){" "}
            <span className="text-rose-500">*</span>
          </label>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFilesAdded(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer ${
              dragActive
                ? "border-blue-500 bg-blue-50/70"
                : "border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/30"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf,.pdf"
              onChange={(e) => {
                handleFilesAdded(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />
            <UploadCloud className="w-10 h-10 text-blue-600 mx-auto mb-2" />
            <p className="text-sm font-black text-slate-800">
              اسحب الصور أو ملفات PDF هنا، أو انقر للاختيار
            </p>
            <p className="text-xs text-slate-500 mt-1">
              الصيغ المدعومة: JPG, PNG, WEBP, PDF
            </p>
          </div>

          {selectedFiles.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {selectedFiles.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.isPdf ? (
                      <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {item.file.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.isPdf ? "PDF" : "صورة"} •{" "}
                        {formatFileSize(item.file.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSelectedFile(item.id)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 cursor-pointer shrink-0"
                    aria-label="إزالة الملف"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-black shadow-sm disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري الرفع والإرسال...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>إرسال التقرير للإدارة</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Previous Reports List */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-black text-slate-900">
            سجل تقاريري المرسلة ({reports.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-600">
              لم ترفع أي تقارير بعد
            </p>
            <p className="text-xs text-slate-400">
              استخدم النموذج بالأعلى لإرفاق صور أو ملفات PDF وإرسالها للإدارة.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {reports.map((rep) => {
              const statusMeta =
                REPORT_STATUS_META[rep.status] || REPORT_STATUS_META.PENDING;
              const catMeta =
                REPORT_CATEGORIES[rep.category] || REPORT_CATEGORIES.GENERAL;

              return (
                <div key={rep._id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-slate-900">
                          {rep.title}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${catMeta.color}`}
                        >
                          {catMeta.label}
                        </span>
                      </div>

                      {rep.description && (
                        <p className="text-xs text-slate-600">
                          {rep.description}
                        </p>
                      )}

                      <p className="text-[11px] text-slate-400">
                        تاريخ الرفع:{" "}
                        {new Date(rep.createdAt).toLocaleString("ar-EG")}
                      </p>
                    </div>

                    {rep.status !== "APPROVED" && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rep)}
                        className="self-start inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>

                  {/* Admin Feedback Note */}
                  {rep.adminNote && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-2 text-xs">
                      <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-black text-slate-800">
                          ملاحظة الإدارة
                          {rep.reviewedBy?.name
                            ? ` (${rep.reviewedBy.name})`
                            : ""}
                          :{" "}
                        </span>
                        <span className="text-slate-700">{rep.adminNote}</span>
                      </div>
                    </div>
                  )}

                  {/* Attachments */}
                  <div className="flex flex-wrap gap-2">
                    {(rep.attachments || []).map((att, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPreviewAttachment(att)}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-800 border border-slate-200 hover:border-blue-200 text-xs font-bold transition-colors cursor-pointer"
                      >
                        {att.fileType === "PDF" ? (
                          <FileText className="w-3.5 h-3.5 text-rose-600" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        <span className="max-w-[180px] truncate">
                          {att.fileName}
                        </span>
                        <Eye className="w-3.5 h-3.5 opacity-70" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ReportAttachmentModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="حذف التقرير"
        message={`هل تريد حذف التقرير "${deleteTarget?.title}"؟`}
        confirmLabel="نعم، حذف"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
