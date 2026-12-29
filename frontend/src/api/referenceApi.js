import apiClient from './client';

export const referenceApi = {
  async getDepartments() {
    const { data } = await apiClient.get('/departments');
    return data;
  },

  async createDepartment(payload) {
    const { data } = await apiClient.post('/departments', payload);
    return data;
  },

  async updateDepartment(departmentId, payload) {
    const { data } = await apiClient.put(`/departments/${departmentId}`, payload);
    return data;
  },

  async deleteDepartment(departmentId) {
    const { data } = await apiClient.delete(`/departments/${departmentId}`);
    return data;
  },

  async getRoles() {
    const { data } = await apiClient.get('/roles');
    return data;
  },

  async createRole(payload) {
    const { data } = await apiClient.post('/roles', payload);
    return data;
  },

  async updateRole(roleId, payload) {
    const { data } = await apiClient.put(`/roles/${roleId}`, payload);
    return data;
  },

  async deleteRole(roleId) {
    const { data } = await apiClient.delete(`/roles/${roleId}`);
    return data;
  },
};
