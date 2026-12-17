"use client";

import { useState, useEffect } from "react";
import { Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { reportsService } from "@/services/reports.service";
import { formatFileSize } from "./reportConstants";

export default function ReportAttachmentModal({ attachment, onClose }) {
  const [resolved, setResolved] = useState({ url: "", isBlob: false });
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!attachment?.url) return;
    let active = true;
    let createdBlobUrl = null;

    Promise.resolve().then(async () => {
      try {
        setLoading(true);
        setErrorMsg("");
        const result = await reportsService.fetchAttachmentBlobUrl(attachment.url);
        if (!active) {
          if (result?.isBlob && result.url) URL.revokeObjectURL(result.url);
          return;
        }
        if (result?.isBlob) createdBlobUrl = result.url;
        setResolved(result || { url: "", isBlob: false });
      } catch {
        if (active) setErrorMsg("تعذر تحميل المرفق للعرض");
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
    };
  }, [attachment]);

  return (
    <Modal
      isOpen={Boolean(attachment)}
      onClose={onClose}
      title={attachment?.fileName || "معاينة المرفق"}
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between w-full gap-2">
          <span className="text-xs font-semibold text-slate-500">
            {attachment?.fileType === "PDF" ? "ملف PDF" : "صورة"} •{" "}
            {formatFileSize(attachment?.fileSize)}
          </span>
          <div className="flex items-center gap-2">
            {resolved.url && (
              <>
                <a
                  href={resolved.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>فتح في تبويب</span>
                </a>
                <a
                  href={resolved.url}
                  download={attachment?.fileName || "report-file"}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل</span>
                </a>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      }
    >
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <span className="text-xs font-bold">جاري تحميل المرفق...</span>
        </div>
      ) : errorMsg ? (
        <div className="py-14 text-center text-rose-600 text-sm font-bold">
          {errorMsg}
        </div>
      ) : !resolved.url ? null : attachment?.fileType === "PDF" ? (
        <div className="space-y-3">
          <iframe
            src={resolved.url}
            title={attachment.fileName}
            className="w-full h-[65vh] rounded-xl border border-slate-200 bg-slate-100"
          />
          <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-1">
            <FileText className="w-3.5 h-3.5" />
            <span>
              في الجوال إذا لم يظهر الملف داخل الإطار اضغط &quot;فتح في تبويب&quot; أو &quot;تحميل&quot;.
            </span>
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-center bg-slate-50 rounded-2xl p-3 border border-slate-200 max-h-[68vh] overflow-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolved.url}
            alt={attachment?.fileName || "صورة التقرير"}
            className="max-w-full max-h-[62vh] object-contain rounded-xl shadow-sm"
          />
        </div>
      )}
    </Modal>
  );
}
