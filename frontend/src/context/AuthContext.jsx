import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { authApi } from '../api/authApi';
import { employeeApi } from '../api/employeeApi';
import { clearStoredToken, getStoredToken, setStoredToken } from '../api/client';
import { isAdminRole } from '../utils/roles';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(() => Boolean(getStoredToken()));
  const [expiresInMinutes, setExpiresInMinutes] = useState(null);
  const unauthorizedNotifiedRef = useRef(false);

  const clearSession = useCallback(() => {
    clearStoredToken();
    setUser(null);
    setExpiresInMinutes(null);
    queryClient.clear();
  }, [queryClient]);

  const refreshProfile = useCallback(async () => {
    const data = await employeeApi.getMyProfile();
    if (data?.employee) {
      setUser(data.employee);
      queryClient.setQueryData(['myProfile'], data);
    }
    return data?.employee || null;
  }, [queryClient]);

  // Restore session on page refresh using GET /employees/me
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      return undefined;
    }

    let isMounted = true;
    employeeApi
      .getMyProfile()
      .then((data) => {
        if (isMounted && data?.employee) {
          setUser(data.employee);
          queryClient.setQueryData(['myProfile'], data);
          unauthorizedNotifiedRef.current = false;
        }
      })
      .catch((error) => {
        if (isMounted && error?.response?.status === 401) {
          clearSession();
        } else if (isMounted) {
          clearSession();
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsInitializing(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [clearSession, queryClient]);

  // Listen for 401 responses emitted by Axios interceptor
  useEffect(() => {
    const handleUnauthorized = (event) => {
      clearSession();
      if (!unauthorizedNotifiedRef.current) {
        unauthorizedNotifiedRef.current = true;
        toast.error(
          event?.detail?.message || 'Your session has expired. Please sign in again.'
        );
      }
    };

    window.addEventListener('portal:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('portal:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const login = useCallback(
    async (credentials) => {
      const data = await authApi.login(credentials);
      setStoredToken(data.access_token);
      unauthorizedNotifiedRef.current = false;
      setExpiresInMinutes(data.expires_in_minutes ?? null);
      setUser(data.employee);

      // Hydrate full profile (including department & created_at) from /employees/me
      try {
        const profileData = await employeeApi.getMyProfile();
        if (profileData?.employee) {
          setUser(profileData.employee);
          queryClient.setQueryData(['myProfile'], profileData);
        }
      } catch {
        // Keep login response employee object if profile hydration transiently fails
      }

      return data;
    },
    [queryClient]
  );

  const register = useCallback(async (payload) => {
    return authApi.register(payload);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await authApi.logout();
      }
    } catch {
      // Clear local session even if token already expired on the server
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = {
    user,
    setUser,
    isAuthenticated: Boolean(user && getStoredToken()),
    isAdmin: isAdminRole(user?.role),
    isInitializing,
    expiresInMinutes,
    login,
    register,
    logout,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
