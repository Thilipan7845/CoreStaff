import apiClient from './client';

function extractFilename(contentDisposition, fallback) {
  if (!contentDisposition) return fallback;
  const match = contentDisposition.match(/filename="?([^"]+)"?/i);
  return match?.[1] || fallback;
}

export const payrollApi = {
  async getMine() {
    const { data } = await apiClient.get('/payroll/me');
    return data;
  },
  async getSalaryStructures() {
    const { data } = await apiClient.get('/payroll/admin/salary-structures');
    return data;
  },

  async updateSalaryStructure(employeeId, payload) {
    const { data } = await apiClient.put(
      `/payroll/admin/employees/${employeeId}/salary`,
      payload
    );
    return data;
  },

  async generate(month, year) {
    const { data } = await apiClient.post('/payroll/admin/generate', { month, year });
    return data;
  },

  async updateDraft(payrollId, payload) {
    const { data } = await apiClient.patch(
      `/payroll/admin/records/${payrollId}/draft`,
      payload
    );
    return data;
  },

  async finalize(payrollId) {
    const { data } = await apiClient.post(
      `/payroll/admin/records/${payrollId}/finalize`
    );
    return data;
  },

  async updatePayment(payrollId, paymentStatus) {
    const { data } = await apiClient.patch(
      `/payroll/admin/records/${payrollId}/payment`,
      { payment_status: paymentStatus }
    );
    return data;
  },

  async getAdminRecords({ month, year, employeeId, departmentId, paymentStatus, finalized } = {}) {
    const params = {};
    if (month) params.month = month;
    if (year) params.year = year;
    if (employeeId) params.employee_id = employeeId;
    if (departmentId) params.department_id = departmentId;
    if (paymentStatus) params.payment_status = paymentStatus;
    if (finalized !== undefined) params.finalized = finalized;
    const { data } = await apiClient.get('/payroll/admin/records', { params });
    return data;
  },

  async exportCsv({ month, year, employeeId, departmentId, paymentStatus } = {}) {
    const params = { month, year };
    if (employeeId) params.employee_id = employeeId;
    if (departmentId) params.department_id = departmentId;
    if (paymentStatus) params.payment_status = paymentStatus;
    const response = await apiClient.get('/payroll/admin/export-csv', {
      params,
      responseType: 'blob',
    });
    const fallback = `payroll_${month}_${year}.csv`;
    return {
      blob: response.data,
      filename: extractFilename(response.headers?.['content-disposition'], fallback),
    };
  },

  async exportPdf({ month, year, employeeId, departmentId, paymentStatus } = {}) {
    const params = { month, year };
    if (employeeId) params.employee_id = employeeId;
    if (departmentId) params.department_id = departmentId;
    if (paymentStatus) params.payment_status = paymentStatus;
    const response = await apiClient.get('/payroll/admin/export-pdf', {
      params,
      responseType: 'blob',
    });
    const fallback = `payroll_${month}_${year}.pdf`;
    return {
      blob: response.data,
      filename: extractFilename(response.headers?.['content-disposition'], fallback),
    };
  },
};
