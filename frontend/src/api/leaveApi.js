import apiClient from './client';

export const leaveApi = {
  async getSummary() {
    const { data } = await apiClient.get('/leaves/summary');
    return data;
  },

  async apply(payload) {
    const { data } = await apiClient.post('/leaves/apply', payload);
    return data;
  },

  async getMine({ status, leaveType, month, year } = {}) {
    const params = {};
    if (status) params.status = status;
    if (leaveType) params.leave_type = leaveType;
    if (month) params.month = month;
    if (year) params.year = year;
    const { data } = await apiClient.get('/leaves/me', { params });
    return data;
  },

  async getById(applicationId) {
    const { data } = await apiClient.get(`/leaves/${applicationId}`);
    return data;
  },

  async cancel(applicationId) {
    const { data } = await apiClient.post(`/leaves/${applicationId}/cancel`);
    return data;
  },
};
