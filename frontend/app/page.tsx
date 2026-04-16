'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('nc_token');
    const user = localStorage.getItem('nc_user');

    if (token && user) {
      try {
        const parsed = JSON.parse(user);
        if (parsed.role === 'ADMIN') {
          router.replace('/admin/dashboard');
        } else {
          router.replace('/calendar');
        }
        return;
      } catch {
        localStorage.removeItem('nc_user');
      }
    }
    router.replace('/login');
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-night-900">
      <div className="text-white text-xl animate-pulse">Laden...</div>
    </div>
  );
}
