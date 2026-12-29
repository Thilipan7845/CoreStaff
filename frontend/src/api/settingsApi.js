import apiClient from './client';

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export const settingsApi = {
  async getMyPreferences() {
    const { data } = await apiClient.get('/settings/me/preferences');
    return data;
  },

  async updateMyPreferences(payload) {
    const { data } = await apiClient.put('/settings/me/preferences', payload);
    return data;
  },

  async uploadMyPhoto(file) {
    const content_base64 = await fileToBase64(file);
    const { data } = await apiClient.post('/settings/me/photo', { content_base64 });
    return data;
  },

  async deleteMyPhoto() {
    const { data } = await apiClient.delete('/settings/me/photo');
    return data;
  },

  async fetchProtectedImage(url) {
    const { data } = await apiClient.get(url, { responseType: 'blob' });
    return URL.createObjectURL(data);
  },

  async getCompanySettings() {
    const { data } = await apiClient.get('/settings/admin/company');
    return data;
  },

  async updateCompanySettings(payload) {
    const { data } = await apiClient.put('/settings/admin/company', payload);
    return data;
  },

  async uploadCompanyLogo(file) {
    const content_base64 = await fileToBase64(file);
    const { data } = await apiClient.post('/settings/admin/company/logo', { content_base64 });
    return data;
  },

  async deleteCompanyLogo() {
    const { data } = await apiClient.delete('/settings/admin/company/logo');
    return data;
  },

  async getAuditLogs({ limit = 40, offset = 0, action } = {}) {
    const { data } = await apiClient.get('/settings/admin/audit-logs', {
      params: { limit, offset, action: action || undefined },
    });
    return data;
  },
};
