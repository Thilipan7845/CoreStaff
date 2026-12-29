import apiClient from './client';

function extractFilename(contentDisposition, fallback = 'attendance.csv') {
  if (!contentDisposition) return fallback;
  const match = contentDisposition.match(/filename="?([^"]+)"?/i);
  return match?.[1] || fallback;
}

export const attendanceApi = {
  async getAdminRecords({ attendanceDate, month, year, employeeId, departmentId } = {}) {
    const params = {};
    if (attendanceDate) params.attendance_date = attendanceDate;
    if (month) params.month = month;
    if (year) params.year = year;
    if (employeeId) params.employee_id = employeeId;
    if (departmentId) params.department_id = departmentId;
    const { data } = await apiClient.get('/admin/attendance', { params });
    return data;
  },

  async getAdminReportRecords({ month, year, employeeId, departmentId, status } = {}) {
    const params = {};
    if (month) params.month = month;
    if (year) params.year = year;
    if (employeeId) params.employee_id = employeeId;
    if (departmentId) params.department_id = departmentId;
    if (status) params.status = status;
    const { data } = await apiClient.get('/attendance/admin/all', { params });
    return data;
  },

  async exportAdminCsv({ startDate, endDate, month, year, employeeId, departmentId, status } = {}) {
    const params = {};
    if (startDate || endDate) {
      if (!startDate || !endDate) {
        throw new Error('Both export start and end dates are required.');
      }
      params.from_date = startDate;
      params.to_date = endDate;
    } else {
      if (month) params.month = month;
      if (year) params.year = year;
    }
    if (employeeId) params.employee_id = employeeId;
    if (departmentId) params.department_id = departmentId;
    if (status) params.status = status;
    const response = await apiClient.get('/attendance/admin/export/csv', {
      params,
      responseType: 'blob',
    });
    return {
      blob: response.data,
      filename: extractFilename(
        response.headers?.['content-disposition'],
        'admin-attendance.csv'
      ),
    };
  },

  async getToday() {
    const { data } = await apiClient.get('/attendance/today');
    return data;
  },

  async getSummary({ startDate, endDate, month, year } = {}) {
    const params = {};
    if (startDate && endDate) {
      params.start_date = startDate;
      params.end_date = endDate;
    } else {
      if (month) params.month = month;
      if (year) params.year = year;
    }
    const { data } = await apiClient.get('/attendance/summary', { params });
    return data;
  },

  async getHistory({ startDate, endDate, month, year } = {}) {
    const params = {};
    if (startDate && endDate) {
      params.start_date = startDate;
      params.end_date = endDate;
    } else {
      if (month) params.month = month;
      if (year) params.year = year;
    }
    const { data } = await apiClient.get('/attendance/history', { params });
    return data;
  },

  async getSessions({ startDate, endDate, month, year } = {}) {
    const params = {};
    if (startDate && endDate) {
      params.start_date = startDate;
      params.end_date = endDate;
    } else {
      if (month) params.month = month;
      if (year) params.year = year;
    }
    const { data } = await apiClient.get('/attendance/sessions', { params });
    return data;
  },

  async exportCsv({ startDate, endDate, month, year } = {}) {
    const params = {};
    if (startDate || endDate) {
      if (!startDate || !endDate) {
        throw new Error('Both export start and end dates are required.');
      }
      params.from_date = startDate;
      params.to_date = endDate;
    } else {
      if (month) params.month = month;
      if (year) params.year = year;
    }

    const response = await apiClient.get('/attendance/export/csv', {
      params,
      responseType: 'blob',
    });

    const filename = extractFilename(response.headers?.['content-disposition'], 'attendance.csv');
    return { blob: response.data, filename };
  },

  async getHolidays({ year } = {}) {
    const params = {};
    if (year) params.year = year;
    const { data } = await apiClient.get('/attendance/holidays', { params });
    return data;
  },
};
