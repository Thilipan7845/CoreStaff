import apiClient from './client';

export const employeeApi = {
  async getMyProfile() {
    const { data } = await apiClient.get('/employees/me');
    return data;
  },

  async updateMyProfile(payload) {
    const { data } = await apiClient.put('/employees/me', payload);
    return data;
  },


  async getAllEmployees() {
    // Trailing slash required to match FastAPI @router.get("/") on /employees
    const { data } = await apiClient.get('/employees/');
    return data;
  },

  async getEmployeeById(employeeId) {
    const { data } = await apiClient.get(`/employees/${employeeId}`);
    return data;
  },

  async updateEmployee(employeeId, payload) {
    const { data } = await apiClient.put(`/employees/${employeeId}`, payload);
    return data;
  },

  async updateEmployeeStatus(employeeId, employmentStatus) {
    const { data } = await apiClient.patch(`/employees/${employeeId}/status`, {
      employment_status: employmentStatus,
    });
    return data;
  },

  async deleteEmployee(employeeId) {
    const { data } = await apiClient.delete(`/employees/${employeeId}`);
    return data;
  },
};
