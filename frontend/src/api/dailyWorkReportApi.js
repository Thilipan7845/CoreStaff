import apiClient from './client';

export const dailyWorkReportApi = {
  async getMyReportProjects() {
    const { data } = await apiClient.get('/api/employee/daily-work-reports/projects');
    return data;
  },

  async submit(payload) {
    const { data } = await apiClient.post('/api/employee/daily-work-reports', payload);
    return data;
  },

  async getAdminReports(params = {}) {
    const cleanParams = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) {
        cleanParams[key] = value;
      }
    });
    const { data } = await apiClient.get('/api/admin/daily-work-reports', {
      params: cleanParams,
    });
    return data;
  },
};
