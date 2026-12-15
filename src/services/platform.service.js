import api from "@/lib/api";

export const platformService = {
  getOverview: async () => {
    const { data } = await api.get("/platform/overview", {
      headers: { "X-School-Section": "platform" },
    });
    return data;
  },

  createSectionAdmin: async (payload) => {
    const { data } = await api.post("/platform/section-admins", payload, {
      headers: { "X-School-Section": "platform" },
    });
    return data;
  },

  toggleSectionAdminStatus: async (id) => {
    const { data } = await api.patch(
      `/platform/section-admins/${id}/toggle-status`,
      {},
      { headers: { "X-School-Section": "platform" } },
    );
    return data;
  },

  resetSectionAdminPassword: async (id, newPassword) => {
    const { data } = await api.patch(
      `/platform/section-admins/${id}/reset-password`,
      { newPassword },
      { headers: { "X-School-Section": "platform" } },
    );
    return data;
  },
};
