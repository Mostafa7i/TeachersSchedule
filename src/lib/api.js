// lib/api.js - Axios instance configured for the backend API
import axios from 'axios';
import Cookies from 'js-cookie';
import { getActiveSection, stripSectionPrefix, withSectionPath } from './sections';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true, // Send HttpOnly cookies
  timeout: 25000, // Prevent infinite loading hangs on stalled connections
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor — attach token and active school section if available
api.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token =
        Cookies.get('auth_token') ||
        Cookies.get('token') ||
        localStorage.getItem('auth_token') ||
        localStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      config.headers['X-School-Section'] = getActiveSection();
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle timeouts & 401 gracefully without redirect loops
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      error.userMessage =
        'استغرق الاتصال بالخادم وقتاً طويلاً، يرجى المحاولة مرة أخرى.';
    } else if (!error.response) {
      error.userMessage =
        'تعذر الاتصال بالخادم، تأكد من اتصالك بالإنترنت وحاول مجدداً.';
    }

    if (error.response?.status === 401) {
      const url = error.config?.url || '';
      const isAuthEndpoint =
        url.includes('/auth/me') ||
        url.includes('/auth/login') ||
        url.includes('/auth/google');
      const isLoginPage =
        typeof window !== 'undefined' &&
        stripSectionPrefix(window.location.pathname).startsWith('/login');

      // Clear invalid/expired tokens only on explicit 401
      if (typeof window !== 'undefined') {
        Cookies.remove('auth_token', { path: '/' });
        Cookies.remove('token', { path: '/' });
        localStorage.removeItem('auth_token');
        localStorage.removeItem('token');
      }

      // Only redirect if NOT already on login page and NOT an auth check/login request
      if (typeof window !== 'undefined' && !isLoginPage && !isAuthEndpoint) {
        const activeSec = getActiveSection();
        window.location.href =
          activeSec === 'platform'
            ? '/platform/login'
            : withSectionPath('/login', activeSec);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
