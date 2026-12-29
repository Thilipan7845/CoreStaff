import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'portal_access_token';
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8001';

export function getStoredToken() {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
}

export function clearStoredToken() {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

/**
 * Normalizes FastAPI and Axios errors into a friendly user message
 * and optional per-field error dictionary for 422 Pydantic errors.
 */
export function normalizeApiError(error) {
  if (!error) {
    return { status: 0, message: 'An unexpected error occurred.', fieldErrors: {} };
  }

  if (!error.response) {
    return {
      status: 0,
      message: 'Unable to reach the server. Please verify the backend service is running.',
      fieldErrors: {},
    };
  }

  const { status, data } = error.response;
  const fieldErrors = {};
  let message = 'Request failed. Please try again.';

  if (typeof data?.detail === 'string') {
    message = data.detail;
  } else if (Array.isArray(data?.detail)) {
    const messages = data.detail.map((item) => {
      const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null;
      if (field && typeof field === 'string') {
        fieldErrors[field] = item.msg;
      }
      return item.msg || 'Validation error';
    });
    message = messages[0] || 'Please check the highlighted fields.';
  } else if (typeof data?.message === 'string') {
    message = data.message;
  } else if (status === 401) {
    message = 'Your session has expired or is invalid. Please sign in again.';
  } else if (status === 403) {
    message = 'You do not have permission to perform this action.';
  } else if (status === 404) {
    message = 'The requested record was not found.';
  } else if (status === 409) {
    message = 'This action conflicts with existing data.';
  } else if (status >= 500) {
    message = 'A server error occurred. Please try again later.';
  }

  return { status, message, fieldErrors };
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    // Only auto-logout on 401 (expired/invalid JWT) outside login/register.
    // Never auto-logout on 403 (forbidden Admin-only endpoint for normal employees).
    if (status === 401 && !isAuthAttempt) {
      clearStoredToken();
      window.dispatchEvent(
        new CustomEvent('portal:unauthorized', {
          detail: normalizeApiError(error),
        })
      );
    }

    const normalized = normalizeApiError(error);
    error.normalized = normalized;
    return Promise.reject(error);
  }
);

export default apiClient;
