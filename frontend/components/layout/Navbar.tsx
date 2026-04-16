'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useNotifications } from '@/context/NotificationContext';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  badgeSection?: string; // key into bySection
  icon: React.ReactNode;
}

const employeeNavItems: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    badgeSection: 'dashboard',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    ),
  },
  {
    href: '/availability',
    label: 'Verfügbarkeit',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    href: '/swap',
    label: 'Tausch',
    badgeSection: 'swap',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
      </svg>
    ),
  },
  {
    href: '/profile',
    label: 'Profil',
    badgeSection: 'profile',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    ),
  },
];

const adminNavItems: NavItem[] = [
  {
    href: '/admin/dashboard',
    label: 'Dashboard',
    badgeSection: 'dashboard',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    ),
  },
  {
    href: '/admin/requests',
    label: 'Anfragen',
    badgeSection: 'requests',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    ),
  },
  {
    href: '/admin/plan-089',
    label: '089 Plan',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18M10 3v18M14 3v18" />
      </svg>
    ),
  },
  {
    href: '/admin/employees',
    label: 'Mitarbeiter',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
];

const NAV_RED = '#e62233';

function NotificationDot({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      className="absolute -top-1 -right-1 min-w-[16px] h-4 flex items-center justify-center rounded-full text-[9px] font-bold text-white leading-none px-0.5"
      style={{ background: NAV_RED, boxShadow: '0 0 6px rgba(230,34,51,0.8)' }}
    >
      {count > 9 ? '9+' : count}
    </span>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const { unread } = useNotifications();

  const navItems = user?.role === 'ADMIN' ? adminNavItems : employeeNavItems;
  const userName = user?.firstName
    ? `${user.firstName}${user.lastName ? ' ' + user.lastName : ''}`.trim()
    : user?.name ?? '';

  function getBadgeCount(item: NavItem): number {
    if (!item.badgeSection) return 0;
    return unread.bySection[item.badgeSection] ?? 0;
  }

  return (
    <>
      {/* Desktop top navbar */}
      <nav
        className="hidden md:flex fixed top-0 left-0 right-0 z-40 h-14 items-center px-6 gap-6"
        style={{
          backgroundColor: '#0f0f0f',
          borderBottom: '1px solid rgba(230,34,51,0.4)',
          boxShadow: '0 4px 24px rgba(230,34,51,0.45), 0 8px 48px rgba(230,34,51,0.18)',
        }}
      >
        {/* Logo + Name */}
        <Link
          href={user?.role === 'ADMIN' ? '/admin/plan-089' : '/dashboard'}
          className="flex items-center gap-3 mr-6 flex-shrink-0"
        >
          <div className="relative h-11 w-11 flex-shrink-0">
            <Image
              src="/logo-089.jpg"
              alt="089 Bar"
              fill
              className="object-contain"
              style={{ filter: 'invert(1)' }}
              sizes="44px"
            />
          </div>
          <span className="font-bold text-sm tracking-widest text-white uppercase">
            Dienstplaner
          </span>
        </Link>

        {/* Nav Links */}
        <div className="flex items-center gap-1 flex-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
            const badgeCount = getBadgeCount(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'relative flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-[#e62233] text-white shadow-[0_0_14px_rgba(230,34,51,0.7)] ring-1 ring-red-500/40'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                )}
              >
                {item.icon}
                {item.label}
                <NotificationDot count={badgeCount} />
              </Link>
            );
          })}
        </div>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-white/15 transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-xs font-bold flex-shrink-0"
              style={{ color: NAV_RED }}>
              {userName.charAt(0).toUpperCase()}
            </div>
            <span className="text-sm text-white font-medium">{userName}</span>
          </button>

          {showUserMenu && (
            <div className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-xl border border-gray-200 py-1 z-50">
              <div className="px-3 py-2.5 border-b border-gray-100">
                <p className="text-sm font-semibold text-gray-900">{userName}</p>
                <p className="text-xs text-gray-500 mt-0.5">{user?.email}</p>
              </div>
              <button
                onClick={() => { setShowUserMenu(false); logout(); }}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors font-medium"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Abmelden
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* Mobile bottom nav */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 safe-area-bottom"
        style={{
          backgroundColor: '#0f0f0f',
          borderTop: '1px solid rgba(230,34,51,0.4)',
          boxShadow: '0 -4px 24px rgba(230,34,51,0.35), 0 -8px 40px rgba(230,34,51,0.12)',
        }}
      >
        <div className="flex">
          {navItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
            const badgeCount = getBadgeCount(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="relative flex-1 flex flex-col items-center gap-0.5 py-2.5 px-1 transition-colors"
                style={{ color: isActive ? NAV_RED : 'rgba(255,255,255,0.55)' }}
              >
                <div
                  className="p-1.5 rounded-xl transition-colors"
                  style={isActive ? { backgroundColor: 'rgba(230,34,51,0.1)' } : {}}
                >
                  {item.icon}
                </div>
                <span className="text-[10px] font-semibold">{item.label}</span>
                <NotificationDot count={badgeCount} />
              </Link>
            );
          })}
          <button
            onClick={logout}
            className="flex-1 flex flex-col items-center gap-0.5 py-2.5 px-1 text-white/40"
          >
            <div className="p-1.5 rounded-xl">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </div>
            <span className="text-[10px] font-semibold">Logout</span>
          </button>
        </div>
      </nav>
    </>
  );
}
