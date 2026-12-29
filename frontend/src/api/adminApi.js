import apiClient from './client';

export const adminApi = {
  async getOverview() {
    const { data } = await apiClient.get('/admin/statistics');
    return data;
  },

  async getAnalytics({ days = 7 } = {}) {
    const { data } = await apiClient.get('/admin/analytics', { params: { days } });
    return data;
  },

  async getLeaveRequests(params = {}) {
    const { data } = await apiClient.get('/leaves/admin/all', { params });
    return data;
  },

  async decideLeave(applicationId, payload) {
    const { data } = await apiClient.post(
      `/leaves/admin/${applicationId}/decision`,
      payload
    );
    return data;
  },

  async exportReport(reportType, {
    startDate,
    endDate,
    month,
    year,
    departmentId,
    employmentStatus,
    status,
  } = {}) {
    const params = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    if (month) params.month = month;
    if (year) params.year = year;
    if (departmentId) params.department_id = departmentId;
    if (employmentStatus) params.employment_status = employmentStatus;
    if (status) params.status = status;
    const response = await apiClient.get(`/admin/reports/${reportType}/csv`, {
      params,
      responseType: 'blob',
    });
    const match = response.headers?.['content-disposition']?.match(/filename="?([^"]+)"?/i);
    return {
      blob: response.data,
      filename: match?.[1] || `ems_${reportType}_report.csv`,
    };
  },
};
