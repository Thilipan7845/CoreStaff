import apiClient from './client';

export const dashboardApi = {
  async getDashboard() {
    // Trailing slash required to match FastAPI @router.get("/") on /dashboard
    const { data } = await apiClient.get('/dashboard/');
    return data;
  },
};
