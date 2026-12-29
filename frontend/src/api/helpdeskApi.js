import apiClient from './client';

export const helpdeskApi = {
  // Employee endpoints
  async createTicket(payload) {
    const { data } = await apiClient.post('/api/employee/tickets', payload);
    return data;
  },

  async getMyTickets() {
    const { data } = await apiClient.get('/api/employee/tickets');
    return data;
  },

  async getMyTicket(ticketId) {
    const { data } = await apiClient.get(`/api/employee/tickets/${ticketId}`);
    return data;
  },

  async getMyTicketReplies(ticketId) {
    const { data } = await apiClient.get(`/api/employee/tickets/${ticketId}/replies`);
    return data;
  },

  async requestReopen(ticketId) {
    const { data } = await apiClient.post(`/api/employee/tickets/${ticketId}/reopen`);
    return data;
  },

  // Admin endpoints
  async getAssignableEmployees() {
    const { data } = await apiClient.get('/api/admin/tickets/assignable-employees');
    return data;
  },

  async getAdminStatistics() {
    const { data } = await apiClient.get('/api/admin/tickets/statistics');
    return data;
  },

  async getAdminTickets(params = {}) {
    const cleanParams = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) {
        cleanParams[key] = value;
      }
    });
    const { data } = await apiClient.get('/api/admin/tickets', { params: cleanParams });
    return data;
  },

  async updateAdminTicket(ticketId, payload) {
    const { data } = await apiClient.patch(`/api/admin/tickets/${ticketId}`, payload);
    return data;
  },

  async replyToTicket(ticketId, payload) {
    const { data } = await apiClient.post(`/api/admin/tickets/${ticketId}/replies`, payload);
    return data;
  },
};
