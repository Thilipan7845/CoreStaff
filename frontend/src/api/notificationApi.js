import apiClient from './client';

export const notificationApi = {
  async getAllAdmin() {
    const { data } = await apiClient.get('/notifications/');
    return data;
  },

  async create(payload) {
    const { data } = await apiClient.post('/notifications/', payload);
    return data;
  },

  async getMine() {
    const { data } = await apiClient.get('/notifications/me');
    return data;
  },

  async markAsRead(notificationId) {
    const { data } = await apiClient.post(`/notifications/${notificationId}/read`);
    return data;
  },
};
