import apiClient from './client';

export const taskApi = {
  // Admin endpoints
  async getProjectEligibleEmployees(projectId) {
    const { data } = await apiClient.get(`/api/admin/tasks/projects/${projectId}/employees`);
    return data;
  },

  async getAdminTaskStatistics() {
    const { data } = await apiClient.get('/api/admin/tasks/statistics');
    return data;
  },

  async getAdminTasks(params = {}) {
    const cleanParams = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) {
        cleanParams[key] = value;
      }
    });
    const { data } = await apiClient.get('/api/admin/tasks', { params: cleanParams });
    return data;
  },

  async createTask(payload) {
    const { data } = await apiClient.post('/api/admin/tasks', payload);
    return data;
  },

  async updateTask(taskId, payload) {
    const { data } = await apiClient.patch(`/api/admin/tasks/${taskId}`, payload);
    return data;
  },

  async deleteTask(taskId) {
    const { data } = await apiClient.delete(`/api/admin/tasks/${taskId}`);
    return data;
  },

  async getAdminTaskUpdates(taskId) {
    const { data } = await apiClient.get(`/api/admin/tasks/${taskId}/updates`);
    return data;
  },

  // Employee endpoints
  async getMyTasks() {
    const { data } = await apiClient.get('/api/employee/tasks');
    return data;
  },

  async updateMyTaskProgress(taskId, payload) {
    const { data } = await apiClient.patch(`/api/employee/tasks/${taskId}/progress`, payload);
    return data;
  },

  async getMyTaskUpdates(taskId) {
    const { data } = await apiClient.get(`/api/employee/tasks/${taskId}/updates`);
    return data;
  },

  async submitDailyUpdate(taskId, payload) {
    const { data } = await apiClient.post(`/api/employee/tasks/${taskId}/updates`, payload);
    return data;
  },
};
