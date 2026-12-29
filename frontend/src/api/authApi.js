import apiClient from './client';

export const authApi = {
  async register(payload) {
    const { data } = await apiClient.post('/auth/register', payload);
    return data;
  },

  async login(payload) {
    const { data } = await apiClient.post('/auth/login', payload);
    return data;
  },

  async logout() {
    const { data } = await apiClient.post('/auth/logout');
    return data;
  },

  async changePassword(payload) {
    const { data } = await apiClient.post('/auth/password/change', payload);
    return data;
  },

  async requestAdminAccount(payload) {
    const { data } = await apiClient.post('/auth/admin/register-request', payload);
    return data;
  },

  async getAdminRegistrationRequests(status) {
    const params = status ? { status } : undefined;
    const { data } = await apiClient.get('/auth/admin/registration-requests', { params });
    return data;
  },

  async approveAdminRegistrationRequest(requestId) {
    const { data } = await apiClient.post(`/auth/admin/registration-requests/${requestId}/approve`);
    return data;
  },

  async rejectAdminRegistrationRequest(requestId) {
    const { data } = await apiClient.post(`/auth/admin/registration-requests/${requestId}/reject`);
    return data;
  },
};
