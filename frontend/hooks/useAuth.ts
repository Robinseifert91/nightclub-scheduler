'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { User } from '@/types';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('nc_token');
    const stored = localStorage.getItem('nc_user');

    if (token && stored) {
      try {
        setUser(JSON.parse(stored));
      } catch {
        localStorage.removeItem('nc_user');
      }
    }
    setIsLoading(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await api.auth.login(email, password);
      localStorage.setItem('nc_token', data.token);
      localStorage.setItem('nc_user', JSON.stringify(data.user));
      setUser(data.user);

      if (data.user.role === 'ADMIN') {
        router.push('/admin/dashboard');
      } else {
        router.push('/calendar');
      }
    },
    [router]
  );

  const logout = useCallback(() => {
    localStorage.removeItem('nc_token');
    localStorage.removeItem('nc_user');
    setUser(null);
    router.push('/login');
  }, [router]);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.auth.me();
      localStorage.setItem('nc_user', JSON.stringify(data));
      setUser(data);
    } catch {
      logout();
    }
  }, [logout]);

  return { user, isLoading, login, logout, refreshUser };
}
