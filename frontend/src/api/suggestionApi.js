import apiClient from './client';

export const suggestionApi = {
  async create(payload) {
    const { data } = await apiClient.post('/suggestions/', payload);
    return data;
  },

  async getMine() {
    const { data } = await apiClient.get('/suggestions/me');
    return data;
  },

  async getAll() {
    const { data } = await apiClient.get('/suggestions/');
    return data;
  },

  async update(suggestionId, payload) {
    const { data } = await apiClient.patch(`/suggestions/${suggestionId}`, payload);
    return data;
  },
};
