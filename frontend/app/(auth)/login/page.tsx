'use client';

import { useState, FormEvent } from 'react';
import Image from 'next/image';
import { useAuth } from '@/hooks/useAuth';
import Button from '@/components/ui/Button';

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await login(email.trim(), password);
    } catch (err: any) {
      setError(err.message || 'Anmeldung fehlgeschlagen');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden"
      style={{ backgroundColor: '#0a0a0a' }}
    >
      {/* Red ambient glow – top right */}
      <div
        className="absolute -top-32 -right-32 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(230,34,51,0.18) 0%, transparent 70%)' }}
      />
      {/* Red ambient glow – bottom left */}
      <div
        className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(230,34,51,0.10) 0%, transparent 70%)' }}
      />

      <div className="relative w-full max-w-sm">

        {/* Logo */}
        <div className="text-center mb-10">
          <div className="flex items-center justify-center gap-4 mb-6">
            <div className="relative w-16 h-16">
              <Image
                src="/logo-089.jpg"
                alt="089 Bar"
                fill
                className="object-contain"
                style={{ filter: 'invert(1)' }}
                sizes="64px"
              />
            </div>
          </div>
          <h1 className="text-2xl font-bold tracking-widest uppercase" style={{ color: '#fff', letterSpacing: '0.2em' }}>
            Dienstplaner
          </h1>
          <div className="flex items-center justify-center gap-2 mt-2">
            <div className="h-px flex-1" style={{ backgroundColor: '#2a2a2a' }} />
            <span
              className="text-xs font-bold tracking-widest px-2 py-0.5 rounded"
              style={{ backgroundColor: '#e62233', color: '#fff', letterSpacing: '0.15em' }}
            >
              089 BAR
            </span>
            <div className="h-px flex-1" style={{ backgroundColor: '#2a2a2a' }} />
          </div>
        </div>

        {/* Login card */}
        <div
          className="rounded-2xl p-6"
          style={{ backgroundColor: '#141414', border: '1px solid #2a2a2a', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}
        >
          <h2 className="text-base font-semibold mb-5" style={{ color: '#aaa', letterSpacing: '0.1em', textTransform: 'uppercase', fontSize: '11px' }}>
            Anmelden
          </h2>

          {error && (
            <div
              className="mb-4 p-3 rounded-xl text-sm flex items-center gap-2"
              style={{ backgroundColor: 'rgba(230,34,51,0.1)', border: '1px solid rgba(230,34,51,0.3)', color: '#f87171' }}
            >
              <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: '#666' }}>
                E-Mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="deine@email.de"
                required
                autoComplete="email"
                className="w-full px-4 py-3 rounded-xl border text-base"
                style={{
                  backgroundColor: '#1a1a1a',
                  borderColor: '#333',
                  color: '#e8e8e8',
                  outline: 'none',
                }}
                onFocus={e => { e.target.style.borderColor = '#e62233'; e.target.style.boxShadow = '0 0 0 2px rgba(230,34,51,0.2)'; }}
                onBlur={e => { e.target.style.borderColor = '#333'; e.target.style.boxShadow = 'none'; }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: '#666' }}>
                Passwort
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
                className="w-full px-4 py-3 rounded-xl border text-base"
                style={{
                  backgroundColor: '#1a1a1a',
                  borderColor: '#333',
                  color: '#e8e8e8',
                  outline: 'none',
                }}
                onFocus={e => { e.target.style.borderColor = '#e62233'; e.target.style.boxShadow = '0 0 0 2px rgba(230,34,51,0.2)'; }}
                onBlur={e => { e.target.style.borderColor = '#333'; e.target.style.boxShadow = 'none'; }}
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-xl font-semibold text-sm tracking-widest uppercase transition-all duration-150 disabled:opacity-40 mt-2"
              style={{
                backgroundColor: '#e62233',
                color: '#fff',
                letterSpacing: '0.12em',
                boxShadow: '0 0 24px rgba(230,34,51,0.3)',
              }}
              onMouseEnter={e => { (e.target as HTMLElement).style.backgroundColor = '#c01a28'; }}
              onMouseLeave={e => { (e.target as HTMLElement).style.backgroundColor = '#e62233'; }}
            >
              {isLoading ? 'Laden...' : 'Anmelden'}
            </button>
          </form>

          {/* Demo credentials */}
          <div
            className="mt-5 p-3 rounded-xl"
            style={{ backgroundColor: '#1a1a1a', border: '1px solid #2a2a2a' }}
          >
            <p className="text-xs font-medium mb-2 uppercase tracking-wider" style={{ color: '#444' }}>Demo-Zugänge</p>
            <div className="space-y-1 text-xs" style={{ color: '#555' }}>
              <p><span className="font-medium" style={{ color: '#666' }}>Admin:</span> admin@club.de / admin123</p>
              <p><span className="font-medium" style={{ color: '#666' }}>Mitarbeiter:</span> cathi@club.de / pass123</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
