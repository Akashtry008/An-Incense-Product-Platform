import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem('vedapavitra_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('phone'); // phone | email-login | email-register | forgot
  const [redirectAfterAuth, setRedirectAfterAuth] = useState(null);

  const refreshAuth = useCallback(async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('vedapavitra_token') : null;
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch('/api/auth/me', { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          setUser(data.user);
          localStorage.setItem('vedapavitra_user', JSON.stringify(data.user));
          setIsCheckingAuth(false);
          return data.user;
        }
      }
      setUser(null);
    } catch {
      // keep existing state on transient offline
    } finally {
      setIsCheckingAuth(false);
    }
    return null;
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const openAuthModal = useCallback(({ mode = 'phone', redirectTo = null } = {}) => {
    setAuthMode(mode);
    setRedirectAfterAuth(redirectTo);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setRedirectAfterAuth(null);
  }, []);

  const handleAuthSuccess = useCallback(
    (authData) => {
      if (authData?.token) {
        localStorage.setItem('vedapavitra_token', authData.token);
      }
      if (authData?.user) {
        setUser(authData.user);
        localStorage.setItem('vedapavitra_user', JSON.stringify(authData.user));
      }
      const target = redirectAfterAuth;
      setIsAuthModalOpen(false);
      setRedirectAfterAuth(null);

      const isAdminRole = authData?.user?.role === 'SUPER_ADMIN' || authData?.user?.role === 'ADMIN';
      if (isAdminRole && (!target || target === '/account')) {
        navigate('/admin');
      } else if (target) {
        navigate(target);
      }
    },
    [redirectAfterAuth, navigate]
  );

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    localStorage.removeItem('vedapavitra_token');
    localStorage.removeItem('vedapavitra_user');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isCheckingAuth,
        isAuthModalOpen,
        authMode,
        setAuthMode,
        openAuthModal,
        closeAuthModal,
        handleAuthSuccess,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
