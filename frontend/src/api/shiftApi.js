import apiClient from './client';

function cleanParams(params = {}) {
  const out = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) {
      out[key] = value;
    }
  });
  return out;
}

export const shiftApi = {
  // Shifts
  async getShifts() {
    const { data } = await apiClient.get('/api/shifts');
    return data;
  },

  async createShift(payload) {
    const { data } = await apiClient.post('/api/shifts', payload);
    return data;
  },

  async updateShift(shiftId, payload) {
    const { data } = await apiClient.put(`/api/shifts/${shiftId}`, payload);
    return data;
  },

  async deleteShift(shiftId) {
    const { data } = await apiClient.delete(`/api/shifts/${shiftId}`);
    return data;
  },

  // Assignments & Roster (Admin)
  async assignShift(payload) {
    const { data } = await apiClient.post('/api/shifts/assign', payload);
    return data;
  },

  async updateAssignment(assignmentId, payload) {
    const { data } = await apiClient.put(`/api/shifts/assignments/${assignmentId}`, payload);
    return data;
  },

  async deleteAssignment(assignmentId) {
    const { data } = await apiClient.delete(`/api/shifts/assignments/${assignmentId}`);
    return data;
  },

  async getWeeklyRoster(params = {}) {
    const { data } = await apiClient.get('/api/shifts/weekly-roster', {
      params: cleanParams(params),
    });
    return data;
  },

  async getLateArrivals(params = {}) {
    const { data } = await apiClient.get('/api/shifts/late-arrivals', {
      params: cleanParams(params),
    });
    return data;
  },

  // Change Requests (Admin)
  async getAllChangeRequests(status) {
    const { data } = await apiClient.get('/api/shifts/change-requests', {
      params: cleanParams({ status }),
    });
    return data;
  },

  async reviewChangeRequest(requestId, approvalStatus) {
    const { data } = await apiClient.put(`/api/shifts/change-request/${requestId}`, {
      approval_status: approvalStatus,
    });
    return data;
  },

  // Employee endpoints
  async getMySchedule(params = {}) {
    const { data } = await apiClient.get('/api/shifts/my-schedule', {
      params: cleanParams(params),
    });
    return data;
  },

  async createChangeRequest(payload) {
    const { data } = await apiClient.post('/api/shifts/change-request', payload);
    return data;
  },

  async getMyChangeRequests() {
    const { data } = await apiClient.get('/api/shifts/my-requests');
    return data;
  },
};
