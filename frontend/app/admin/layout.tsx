'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import Navbar from '@/components/layout/Navbar';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import ToastProvider from '@/components/ToastProvider';
import { NotificationProvider } from '@/context/NotificationContext';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.push('/login');
      } else if (user.role !== 'ADMIN') {
        router.push('/calendar');
      }
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#111111]">
        <LoadingSpinner size="lg" text="Laden..." />
      </div>
    );
  }

  if (!user || user.role !== 'ADMIN') return null;

  return (
    <NotificationProvider>
      <ToastProvider>
        <div className="min-h-screen bg-[#111111]">
          <Navbar />
          <main className="pt-0 md:pt-14 pb-20 md:pb-0">{children}</main>
        </div>
      </ToastProvider>
    </NotificationProvider>
  );
}
