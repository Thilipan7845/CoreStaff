import apiClient from './client';

export const trainingApi = {
  async getPrograms(params = {}) {
    const { data } = await apiClient.get('/api/training', { params });
    return data;
  },

  async getProgramDetails(trainingId) {
    const { data } = await apiClient.get(`/api/training/${trainingId}`);
    return data;
  },

  async createProgram(payload) {
    const { data } = await apiClient.post('/api/training', payload);
    return data;
  },

  async updateProgram(trainingId, payload) {
    const { data } = await apiClient.put(`/api/training/${trainingId}`, payload);
    return data;
  },

  async deleteProgram(trainingId) {
    const { data } = await apiClient.delete(`/api/training/${trainingId}`);
    return data;
  },

  async getAssignableEmployees(departmentId = null) {
    const params = departmentId ? { department_id: departmentId } : {};
    const { data } = await apiClient.get('/api/training/assignable-employees', { params });
    return data;
  },

  async assignTraining(payload) {
    const { data } = await apiClient.post('/api/training/assign', payload);
    return data;
  },

  async updateAssignmentDeadline(assignmentId, deadline) {
    const { data } = await apiClient.put(`/api/training/assignments/${assignmentId}/deadline`, {
      deadline,
    });
    return data;
  },

  async allowAssessmentRetake(assignmentId) {
    const { data } = await apiClient.post(`/api/training/assignments/${assignmentId}/allow-retake`);
    return data;
  },

  async addActivity(trainingId, payload) {
    const { data } = await apiClient.post(`/api/training/${trainingId}/activities`, payload);
    return data;
  },

  async deleteActivity(activityId) {
    const { data } = await apiClient.delete(`/api/training/activities/${activityId}`);
    return data;
  },

  async uploadMaterial(trainingId, payload) {
    const { data } = await apiClient.post(`/api/training/${trainingId}/materials`, payload);
    return data;
  },

  async deleteMaterial(materialId) {
    const { data } = await apiClient.delete(`/api/training/materials/${materialId}`);
    return data;
  },

  async downloadMaterial(materialId, fallbackFilename = 'training-material') {
    const response = await apiClient.get(`/api/training/materials/${materialId}/download`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    const disposition = response.headers['content-disposition'] || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    link.download = match ? match[1] : fallbackFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  async getAssessmentQuestions(trainingId) {
    const { data } = await apiClient.get(`/api/training/${trainingId}/assessment`);
    return data;
  },

  async createAssessmentQuestion(trainingId, payload) {
    const { data } = await apiClient.post(`/api/training/${trainingId}/assessment`, payload);
    return data;
  },

  async updateAssessmentQuestion(questionId, payload) {
    const { data } = await apiClient.put(`/api/training/assessments/${questionId}`, payload);
    return data;
  },

  async deleteAssessmentQuestion(questionId) {
    const { data } = await apiClient.delete(`/api/training/assessments/${questionId}`);
    return data;
  },

  async getAssessmentResults(trainingId) {
    const { data } = await apiClient.get(`/api/training/${trainingId}/results`);
    return data;
  },

  async submitAssessment(trainingId, answers) {
    const { data } = await apiClient.post(`/api/training/${trainingId}/submit`, { answers });
    return data;
  },

  async getMyTraining(status = null) {
    const params = status && status !== 'ALL' ? { status } : {};
    const { data } = await apiClient.get('/api/training/my-training', { params });
    return data;
  },

  async updateMyProgress(trainingId, activityId, completed) {
    const { data } = await apiClient.put(`/api/training/${trainingId}/progress`, {
      activity_id: activityId,
      completed,
    });
    return data;
  },

  async downloadCertificate(trainingId, employeeId = null) {
    const params = employeeId ? { employee_id: employeeId } : {};
    const response = await apiClient.get(`/api/training/${trainingId}/certificate`, {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    const disposition = response.headers['content-disposition'] || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    link.download = match ? match[1] : `training_${trainingId}_certificate.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  async getTrainingReports(params = {}) {
    const { data } = await apiClient.get('/api/training/reports/summary', { params });
    return data;
  },

  async exportReportsCsv(params = {}) {
    const response = await apiClient.get('/api/training/reports/export-csv', {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'training_completion_report.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
