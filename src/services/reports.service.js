import api from "@/lib/api";
import { uploadImageToCloudinary } from "@/lib/utils";

export const reportsService = {
  async getMyReports() {
    const { data } = await api.get("/reports/my");
    return data;
  },

  /**
   * Uploads selected images to Cloudinary (fast CDN) and sends PDFs/fallback files
   * via multipart/form-data to the backend.
   */
  async createReport({ title, description, category, requestRef, files }) {
    const formData = new FormData();
    formData.append("title", title);
    if (description) formData.append("description", description);
    if (category) formData.append("category", category);
    if (requestRef) formData.append("requestRef", requestRef);

    const cloudAttachments = [];

    for (const file of files) {
      const isImage = file.type?.startsWith("image/");
      if (isImage) {
        try {
          const url = await uploadImageToCloudinary(file);
          cloudAttachments.push({
            fileName: file.name,
            fileType: "IMAGE",
            mimeType: file.type,
            fileSize: file.size,
            url,
          });
          continue;
        } catch {
          // Fallback to backend multipart upload if Cloudinary fails
        }
      }
      formData.append("files", file);
    }

    if (cloudAttachments.length > 0) {
      formData.append("attachments", JSON.stringify(cloudAttachments));
    }

    const { data } = await api.post("/reports", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 60000,
    });
    return data;
  },

  async deleteReport(id) {
    const { data } = await api.delete(`/reports/${id}`);
    return data;
  },

  async getAllReports(params = {}) {
    const { data } = await api.get("/reports", { params });
    return data;
  },

  async reviewReport(id, payload) {
    const { data } = await api.patch(`/reports/${id}/review`, payload);
    return data;
  },

  async createReportRequest(payload) {
    const { data } = await api.post("/reports/requests", payload);
    return data;
  },

  async deleteReportRequest(id) {
    const { data } = await api.delete(`/reports/requests/${id}`);
    return data;
  },

  async fetchAttachmentBlobUrl(attachmentUrl) {
    if (!attachmentUrl) return null;
    if (attachmentUrl.startsWith("http")) return { url: attachmentUrl, isBlob: false };

    const cleanPath = attachmentUrl.startsWith("/api/")
      ? attachmentUrl.slice(4)
      : attachmentUrl;
    const response = await api.get(cleanPath, { responseType: "blob" });
    const blobUrl = URL.createObjectURL(response.data);
    return { url: blobUrl, isBlob: true };
  },
};
