'use client';

// contexts/AuthContext.js — Global auth state + persistent 90-day session provider
import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Cookies from 'js-cookie';
import { authService } from '@/services/auth.service';
import { getActiveSection, withSectionPath } from '@/lib/sections';

const AuthContext = createContext(null);

const SESSION_DAYS = 90;

function persistAuthToken(token) {
  if (!token || typeof window === 'undefined') return;
  Cookies.set('auth_token', token, {
    expires: SESSION_DAYS,
    path: '/',
    sameSite: 'lax',
  });
  localStorage.setItem('auth_token', token);
}

function clearAuthToken() {
  if (typeof window === 'undefined') return;
  Cookies.remove('auth_token', { path: '/' });
  Cookies.remove('token', { path: '/' });
  localStorage.removeItem('auth_token');
  localStorage.removeItem('token');
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // Load current user on mount; only clear tokens on explicit 401/403
  const loadUser = useCallback(async () => {
    try {
      const hasToken =
        typeof window !== 'undefined' &&
        Boolean(
          Cookies.get('auth_token') ||
            Cookies.get('token') ||
            localStorage.getItem('auth_token') ||
            localStorage.getItem('token')
        );

      if (!hasToken) {
        setUser(null);
        return;
      }

      let res;
      try {
        res = await authService.getMe();
      } catch (firstErr) {
        const firstStatus = firstErr?.response?.status;
        // Retry once on transient network/timeout/cold-start errors (never on 401/403)
        if (!firstStatus || firstStatus >= 500) {
          await new Promise((r) => setTimeout(r, 1200));
          res = await authService.getMe();
        } else {
          throw firstErr;
        }
      }
      setUser(res.data);

      // Silently save sliding refreshed token if backend issued a renewal
      if (res.meta?.refreshedToken) {
        persistAuthToken(res.meta.refreshedToken);
      }
    } catch (err) {
      const status = err?.response?.status;
      setUser(null);
      if (status === 401 || status === 403) {
        clearAuthToken();
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        loadUser();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadUser]);

  const login = useCallback(async (email, password) => {
    const res = await authService.login(email, password);
    const loggedUser = res.data?.user || res.data;
    const token = res.data?.token;

    if (token) persistAuthToken(token);
    setUser(loggedUser);
    return loggedUser;
  }, []);

  const googleLogin = useCallback(async (payload) => {
    const res = await authService.googleLogin(payload);
    const loggedUser = res.data?.user || res.data;
    const token = res.data?.token;

    if (token) persistAuthToken(token);
    setUser(loggedUser);
    return loggedUser;
  }, []);

  const completeProfile = useCallback(async (payload) => {
    const res = await authService.completeProfile(payload);
    const updatedUser = res.data?.user || res.data;
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const res = await authService.updateProfile(payload);
    const updatedUser = res.data?.user || res.data;
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await Promise.race([
        authService.logout(),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {
      // Proceed with local logout even if network call fails
    } finally {
      const sec = getActiveSection();
      clearAuthToken();
      setUser(null);
      router.push(sec === 'platform' ? '/platform/login' : withSectionPath('/login', sec));
    }
  }, [router]);

  // Check if user has a specific permission
  const hasPermission = useCallback((permissionName) => {
    if (!user) return false;
    const rolePermissions = user.role?.permissions || [];
    if (user.role?.isSystem) return true;
    return rolePermissions.some((p) => p.name === permissionName);
  }, [user]);

  // Check if user is admin (isSystem role)
  const isAdmin = useCallback(() => {
    if (!user) return false;
    return user.role?.isSystem === true;
  }, [user]);

  const value = useMemo(() => ({
    user,
    loading,
    login,
    googleLogin,
    completeProfile,
    updateProfile,
    logout,
    hasPermission,
    isAdmin,
    refetchUser: loadUser,
  }), [user, loading, login, googleLogin, completeProfile, updateProfile, logout, hasPermission, isAdmin, loadUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
