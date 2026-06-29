import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { apiUrl } from '../utils/api';

export interface User {
  id: number;
  username: string;
  email: string;
  role: string;
  twoFactorEnabled: boolean;
}

interface AuthContextProps {
  user: User | null;
  accessToken: string | null;
  loading: boolean;
  login: (usernameOrEmail: string, password: string, code?: string) => Promise<{ success: boolean; twoFactorRequired?: boolean; message?: string }>;
  registerUser: (username: string, email: string, password: string, role?: string) => Promise<{ success: boolean; message: string }>;
  logout: () => Promise<void>;
  enable2FA: () => Promise<{ success: boolean; qrCodeUrl?: string; secret?: string; message?: string }>;
  verify2FA: (code: string) => Promise<{ success: boolean; message?: string }>;
  disable2FA: () => Promise<{ success: boolean; message?: string }>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextProps | undefined>(undefined);

const INACTIVITY_TIMEOUT = 15 * 60 * 1000; // 15 minutes

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const accessTokenRef = useRef<string | null>(null);

  accessTokenRef.current = accessToken;

  // Logout handler
  const logout = useCallback(async () => {
    try {
      if (accessTokenRef.current) {
        await fetch(apiUrl('/api/auth/logout'), {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessTokenRef.current}`
          }
        });
      }
    } catch (e) {
      console.error('Logout request failed', e);
    } finally {
      setUser(null);
      setAccessToken(null);
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    }
  }, []);

  // Set up inactivity tracking
  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    if (!user) return;

    inactivityTimerRef.current = setTimeout(() => {
      alert('Session expired due to inactivity. You have been logged out.');
      logout();
    }, INACTIVITY_TIMEOUT);
  }, [user, logout]);

  useEffect(() => {
    if (user) {
      const events = ['mousemove', 'keypress', 'click', 'scroll'];
      const handleActivity = () => resetInactivityTimer();

      events.forEach(event => window.addEventListener(event, handleActivity));
      resetInactivityTimer();

      return () => {
        events.forEach(event => window.removeEventListener(event, handleActivity));
        if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
      };
    }
  }, [user, resetInactivityTimer]);

  // Refresh token rotation handler
  const refreshTokens = useCallback(async (): Promise<string | null> => {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) return null;

    try {
      const res = await fetch(apiUrl('/api/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
      });

      if (!res.ok) {
        throw new Error('Refresh failed');
      }

      const data = await res.json();
      setAccessToken(data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      return data.accessToken;
    } catch (error) {
      console.warn('Session refresh expired or invalid, logging out.');
      logout();
      return null;
    }
  }, [logout]);

  // Auto-refresh token prior to expiry
  useEffect(() => {
    if (!accessToken) return;

    // Refresh token every 12 minutes (since it expires in 15m)
    const interval = setInterval(() => {
      refreshTokens();
    }, 12 * 60 * 1000);

    return () => clearInterval(interval);
  }, [accessToken, refreshTokens]);

  // Bootstrapping session on reload
  useEffect(() => {
    const bootstrap = async () => {
      const storedUser = localStorage.getItem('user');
      const refreshToken = localStorage.getItem('refreshToken');

      if (storedUser && refreshToken) {
        const token = await refreshTokens();
        if (token) {
          setUser(JSON.parse(storedUser));
        }
      }
      setLoading(false);
    };
    bootstrap();
  }, [refreshTokens]);

  // Authenticated fetch wrapper
  const authFetch = useCallback(async (url: string, options: RequestInit = {}): Promise<Response> => {
    let currentToken = accessTokenRef.current;
    
    // Attach authorization header
    const headers = new Headers(options.headers || {});
    if (currentToken) {
      headers.set('Authorization', `Bearer ${currentToken}`);
    }
    options.headers = headers;

    let response = await fetch(apiUrl(url), options);

    // If unauthorized, attempt to rotate refresh token and retry once
    if (response.status === 401 && localStorage.getItem('refreshToken')) {
      currentToken = await refreshTokens();
      if (currentToken) {
        const retryHeaders = new Headers(options.headers || {});
        retryHeaders.set('Authorization', `Bearer ${currentToken}`);
        options.headers = retryHeaders;
        response = await fetch(apiUrl(url), options);
      }
    }

    return response;
  }, [refreshTokens]);

  // Login handler
  const login = async (usernameOrEmail: string, password: string, code?: string) => {
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usernameOrEmail, password, code })
      });

      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.message || 'Login failed' };
      }

      if (data.twoFactorRequired) {
        return { success: true, twoFactorRequired: true };
      }

      setUser(data.user);
      setAccessToken(data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      return { success: true };
    } catch (e: any) {
      return { success: false, message: e.message || 'An error occurred during login' };
    }
  };

  // Register handler
  const registerUser = async (username: string, email: string, password: string, role?: string) => {
    try {
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password, role })
      });

      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.message || 'Registration failed' };
      }

      return { success: true, message: data.message };
    } catch (e: any) {
      return { success: false, message: e.message || 'An error occurred during registration' };
    }
  };

  const enable2FA = async () => {
    try {
      const res = await authFetch('/api/auth/2fa/enable', { method: 'POST' });
      const data = await res.json();
      return data;
    } catch (e: any) {
      return { success: false, message: e.message };
    }
  };

  const verify2FA = async (code: string) => {
    try {
      const res = await authFetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      const data = await res.json();
      if (data.success && user) {
        const updated = { ...user, twoFactorEnabled: true };
        setUser(updated);
        localStorage.setItem('user', JSON.stringify(updated));
      }
      return data;
    } catch (e: any) {
      return { success: false, message: e.message };
    }
  };

  const disable2FA = async () => {
    try {
      const res = await authFetch('/api/auth/2fa/disable', { method: 'POST' });
      const data = await res.json();
      if (data.success && user) {
        const updated = { ...user, twoFactorEnabled: false };
        setUser(updated);
        localStorage.setItem('user', JSON.stringify(updated));
      }
      return data;
    } catch (e: any) {
      return { success: false, message: e.message };
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      accessToken,
      loading,
      login,
      registerUser,
      logout,
      enable2FA,
      verify2FA,
      disable2FA,
      authFetch
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
