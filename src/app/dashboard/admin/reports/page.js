"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Eye,
  FileText,
  Image as ImageIcon,
  Megaphone,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { reportsService } from "@/services/reports.service";
import { usersService } from "@/services/users.service";
import Modal from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui";
import ReportAttachmentModal from "@/components/reports/ReportAttachmentModal";
import {
  REPORT_CATEGORIES,
  REPORT_STATUS_META,
} from "@/components/reports/reportConstants";

export default function AdminReportsPage() {
  const toast = useToast();

  const [reports, setReports] = useState([]);
  const [requests, setRequests] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    reviewed: 0,
    approved: 0,
    needsRevision: 0,
  });
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");

  // Modals
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewStatus, setReviewStatus] = useState("APPROVED");
  const [adminNote, setAdminNote] = useState("");
  const [savingReview, setSavingReview] = useState(false);

  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    title: "",
    category: "GENERAL",
    description: "",
    targetTeacher: "",
    dueDate: "",
  });
  const [savingRequest, setSavingRequest] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const [reportsRes, teachersRes] = await Promise.all([
        reportsService.getAllReports(),
        usersService.getTeachers(),
      ]);
      setReports(reportsRes.data?.reports || []);
      setRequests(reportsRes.data?.requests || []);
      if (reportsRes.data?.summary) setSummary(reportsRes.data.summary);
      setTeachers(
        (teachersRes.data || []).filter((t) => !t.email?.startsWith("slot_")),
      );
    } catch {
      toast.error("تعذر تحميل تقارير المعلمين");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchAll();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAll]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (categoryFilter && r.category !== categoryFilter) return false;
      if (q) {
        const titleMatch = r.title?.toLowerCase().includes(q);
        const teacherMatch = r.teacher?.name?.toLowerCase().includes(q);
        return titleMatch || teacherMatch;
      }
      return true;
    });
  }, [reports, statusFilter, categoryFilter, search]);

  const openReview = (report, defaultStatus = "APPROVED") => {
    setReviewTarget(report);
    setReviewStatus(defaultStatus);
    setAdminNote(report.adminNote || "");
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSavingReview(true);
    try {
      const res = await reportsService.reviewReport(reviewTarget._id, {
        status: reviewStatus,
        adminNote: adminNote.trim(),
      });
      toast.success(res.message || "تم حفظ المراجعة بنجاح");
      setReviewTarget(null);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل حفظ المراجعة");
    } finally {
      setSavingReview(false);
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!reqForm.title.trim()) {
      toast.error("يرجى إدخال عنوان التقرير المطلوب");
      return;
    }
    setSavingRequest(true);
    try {
      const res = await reportsService.createReportRequest({
        title: reqForm.title.trim(),
        category: reqForm.category,
        description: reqForm.description.trim(),
        targetTeacher: reqForm.targetTeacher || null,
        dueDate: reqForm.dueDate || null,
      });
      toast.success(res.message || "تم إرسال طلب التقرير للمعلمين");
      setRequestModalOpen(false);
      setReqForm({
        title: "",
        category: "GENERAL",
        description: "",
        targetTeacher: "",
        dueDate: "",
      });
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل إنشاء الطلب");
    } finally {
      setSavingRequest(false);
    }
  };

  const handleDeleteRequest = async (id) => {
    try {
      await reportsService.deleteReportRequest(id);
      toast.success("تم إغلاق وحذف الطلب");
      fetchAll();
    } catch {
      toast.error("تعذر حذف الطلب");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto" dir="rtl">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-800 to-blue-900 text-white flex items-center justify-center shadow-sm shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              تقارير وملفات المعلمين
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              اطلع على الصور وملفات PDF المرفوعة من المعلمين، واطلب تقارير جديدة
              أو اعتمدها.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={() => setRequestModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-black shadow-sm cursor-pointer"
          >
            <ClipboardPlus className="w-4 h-4" />
            <span>طلب تقرير من المعلمين</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <p className="text-xs font-bold text-slate-500">إجمالي التقارير</p>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {summary.total}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <p className="text-xs font-bold text-slate-500">بانتظار المراجعة</p>
          <p className="text-2xl font-black text-amber-600 mt-1">
            {summary.pending}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <p className="text-xs font-bold text-slate-500">معتمدة</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">
            {summary.approved}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <p className="text-xs font-bold text-slate-500">طلبات نشطة حالياً</p>
          <p className="text-2xl font-black text-blue-600 mt-1">
            {requests.length}
          </p>
        </div>
      </div>

      {/* Active Report Requests */}
      {requests.length > 0 && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-blue-950 text-xs sm:text-sm font-black">
            <Megaphone className="w-4 h-4 text-blue-600" />
            <span>طلبات التقارير النشطة المرسلة للمعلمين</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {requests.map((reqItem) => (
              <div
                key={reqItem._id}
                className="inline-flex items-center gap-2 bg-white border border-blue-200 rounded-xl px-3 py-1.5 text-xs"
              >
                <span className="font-black text-slate-900">
                  {reqItem.title}
                </span>
                <span className="text-slate-500 font-semibold">
                  (
                  {reqItem.targetTeacher?.name
                    ? `موجه إلى: ${reqItem.targetTeacher.name}`
                    : "لجميع المعلمين"}
                  )
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteRequest(reqItem._id)}
                  className="text-rose-500 hover:text-rose-700 cursor-pointer"
                  title="حذف الطلب"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بعنوان التقرير أو اسم المعلم..."
            className="w-full pr-10 pl-3 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 text-xs sm:text-sm font-bold bg-slate-50 border border-slate-200 rounded-xl cursor-pointer"
        >
          <option value="">جميع الحالات</option>
          {Object.entries(REPORT_STATUS_META).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 text-xs sm:text-sm font-bold bg-slate-50 border border-slate-200 rounded-xl cursor-pointer"
        >
          <option value="">جميع التصنيفات</option>
          {Object.entries(REPORT_CATEGORIES).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {/* Reports List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden divide-y divide-slate-100">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-600">
              لا توجد تقارير مطابقة للبحث الحالي
            </p>
          </div>
        ) : (
          filteredReports.map((rep) => {
            const statusMeta =
              REPORT_STATUS_META[rep.status] || REPORT_STATUS_META.PENDING;
            const catMeta =
              REPORT_CATEGORIES[rep.category] || REPORT_CATEGORIES.GENERAL;

            return (
              <div
                key={rep._id}
                className="p-4 sm:p-5 hover:bg-slate-50/60 transition-colors space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-slate-900">
                        {rep.title}
                      </span>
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

                    <p className="text-xs font-bold text-blue-700">
                      المعلم: {rep.teacher?.name || "معلم"} •{" "}
                      <span className="text-slate-400 font-normal">
                        {new Date(rep.createdAt).toLocaleString("ar-EG")}
                      </span>
                    </p>

                    {rep.description && (
                      <p className="text-xs text-slate-600">
                        {rep.description}
                      </p>
                    )}
                  </div>

                  {/* Quick Review Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openReview(rep, "APPROVED")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>اعتماد / مراجعة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openReview(rep, "NEEDS_REVISION")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>طلب تعديل</span>
                    </button>
                  </div>
                </div>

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
                      <span className="max-w-[200px] truncate">
                        {att.fileName}
                      </span>
                      <Eye className="w-3.5 h-3.5 opacity-70" />
                    </button>
                  ))}
                </div>

                {rep.adminNote && (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <strong className="text-slate-800">ملاحظة الإدارة: </strong>
                    {rep.adminNote}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Attachment Preview Modal */}
      <ReportAttachmentModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      {/* Review Report Modal */}
      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`مراجعة تقرير: ${reviewTarget?.title || ""}`}
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="px-4 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleSaveReview}
              disabled={savingReview}
              className="px-5 py-2 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {savingReview ? "جاري الحفظ..." : "حفظ المراجعة"}
            </button>
          </div>
        }
      >
        <form onSubmit={handleSaveReview} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              حالة التقرير
            </label>
            <select
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value)}
              className="w-full px-3 py-2 text-sm font-bold bg-slate-50 border border-slate-300 rounded-xl"
            >
              {Object.entries(REPORT_STATUS_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ملاحظة للمعلم (اختياري)
            </label>
            <textarea
              rows={3}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="اكتب ملاحظتك أو سبب طلب التعديل..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
        </form>
      </Modal>

      {/* Request New Report Modal */}
      <Modal
        isOpen={requestModalOpen}
        onClose={() => setRequestModalOpen(false)}
        title="طلب تقرير جديد من المعلمين"
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setRequestModalOpen(false)}
              className="px-4 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleCreateRequest}
              disabled={savingRequest}
              className="px-5 py-2 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {savingRequest ? "جاري الإرسال..." : "إرسال الطلب وإشعار المعلمين"}
            </button>
          </div>
        }
      >
        <form onSubmit={handleCreateRequest} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              عنوان التقرير المطلوب <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={reqForm.title}
              onChange={(e) =>
                setReqForm({ ...reqForm, title: e.target.value })
              }
              required
              placeholder="مثال: رفع كشف درجات منتصف الفصل PDF"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                التصنيف
              </label>
              <select
                value={reqForm.category}
                onChange={(e) =>
                  setReqForm({ ...reqForm, category: e.target.value })
                }
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
              >
                {Object.entries(REPORT_CATEGORIES).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                موجه إلى
              </label>
              <select
                value={reqForm.targetTeacher}
                onChange={(e) =>
                  setReqForm({ ...reqForm, targetTeacher: e.target.value })
                }
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
              >
                <option value="">جميع معلمي القسم</option>
                {teachers.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              آخر موعد للتسليم (اختياري)
            </label>
            <input
              type="date"
              value={reqForm.dueDate}
              onChange={(e) =>
                setReqForm({ ...reqForm, dueDate: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              تعليمات إضافية للمعلم (اختياري)
            </label>
            <textarea
              rows={2}
              value={reqForm.description}
              onChange={(e) =>
                setReqForm({ ...reqForm, description: e.target.value })
              }
              placeholder="مثال: يرجى أن يكون الملف بصيغة PDF ومختوماً..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
