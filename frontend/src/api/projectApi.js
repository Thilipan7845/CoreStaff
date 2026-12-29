import apiClient from './client';

export const projectApi = {
  async getAdminProjects(params = {}) {
    const { data } = await apiClient.get('/admin/projects', { params });
    return data;
  },

  async getAssignableEmployees() {
    const { data } = await apiClient.get('/admin/projects/assignable-employees');
    return data;
  },

  async createProject(payload) {
    const { data } = await apiClient.post('/admin/projects', payload);
    return data;
  },

  async updateProject(projectId, payload) {
    const { data } = await apiClient.put(`/admin/projects/${projectId}`, payload);
    return data;
  },

  async deleteProject(projectId) {
    const { data } = await apiClient.delete(`/admin/projects/${projectId}`);
    return data;
  },

  async assignEmployees(projectId, employeeIds) {
    const { data } = await apiClient.post(`/admin/projects/${projectId}/assign`, {
      employee_ids: employeeIds,
    });
    return data;
  },

  async unassignEmployee(projectId, employeeId) {
    const { data } = await apiClient.delete(
      `/admin/projects/${projectId}/employees/${employeeId}`
    );
    return data;
  },

  async getMyProjects() {
    const { data } = await apiClient.get('/employee/projects');
    return data;
  },

  async updateMyProgress(projectId, payload) {
    const { data } = await apiClient.patch(
      `/employee/projects/${projectId}/progress`,
      payload
    );
    return data;
  },
};
