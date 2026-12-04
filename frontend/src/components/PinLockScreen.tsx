import { FormEvent, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { LoginInput, RegisterInput } from '../types';
import { AccountRecoveryFlow } from './AccountRecoveryFlow';

interface PinLockScreenProps {
  isDemoMode: boolean;
  onLogin: (input: LoginInput) => Promise<void>;
  onRegister: (input: RegisterInput) => Promise<void>;
  onResetRecovery: (email: string, resetToken: string, newPin: string) => Promise<void>;
}

export function PinLockScreen({
  isDemoMode,
  onLogin,
  onRegister,
  onResetRecovery,
}: PinLockScreenProps) {
  const [view, setView] = useState<'auth' | 'recovery'>('auth');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [salonName, setSalonName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await onLogin({ identifier, pin });
      } else {
        await onRegister({ username: identifier, email, pin, salonName });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-dvh flex items-center justify-center p-5"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="w-full max-w-[420px] space-y-6">
        <div className="text-center space-y-2">
          <div
            className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Sparkles className="w-7 h-7" />
          </div>
          <h1 className="font-display text-[32px] font-semibold tracking-tight">GlowUp</h1>
          <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
            Tu agenda personal, simple y siempre ordenada.
          </p>
        </div>

        {view === 'recovery' ? (
          <AccountRecoveryFlow
            initialEmail={identifier.includes('@') ? identifier.trim() : ''}
            isDemoMode={isDemoMode}
            onBackToLogin={(prefill) => {
              if (prefill) {
                setIdentifier(prefill);
              }
              setPin('');
              setError(null);
              setMode('login');
              setView('auth');
            }}
            onCompleteReset={onResetRecovery}
          />
        ) : (
          <div className="g-card rounded-[24px] p-5 space-y-5">
            <div
              className="p-1 rounded-[14px] grid grid-cols-2 gap-1"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="min-h-[48px] rounded-[11px] text-[15px] font-semibold cursor-pointer transition-all"
                style={{
                  backgroundColor: mode === 'login' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'login' ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: mode === 'login' ? 'var(--card-shadow)' : 'none',
                }}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className="min-h-[48px] rounded-[11px] text-[15px] font-semibold cursor-pointer transition-all"
                style={{
                  backgroundColor: mode === 'register' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'register' ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: mode === 'register' ? 'var(--card-shadow)' : 'none',
                }}
              >
                Crear cuenta
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-salon" className="text-[15px] font-semibold block">
                    Nombre de tu salón o emprendimiento
                  </label>
                  <input
                    id="auth-salon"
                    type="text"
                    value={salonName}
                    onChange={(e) => setSalonName(e.target.value)}
                    placeholder="Ej. Salón de Marta"
                    className="g-input w-full rounded-[14px] px-4"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-username" className="text-[15px] font-semibold block">
                  {mode === 'login' ? 'Usuario o correo' : 'Usuario'}
                </label>
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    mode === 'login'
                      ? isDemoMode
                        ? 'demo o demo@miagenda.local'
                        : 'Ej. marta.salon o tu@correo.com'
                      : 'Ej. marta.salon'
                  }
                  className="g-input w-full rounded-[14px] px-4"
                />
              </div>

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="text-[15px] font-semibold block">
                    Correo de recuperación
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="g-input w-full rounded-[14px] px-4"
                  />
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Único por cuenta. Sirve para entrar o recuperar tu usuario y PIN desde otro
                    dispositivo.
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-pin" className="text-[15px] font-semibold block">
                  PIN (4 a 6 números)
                </label>
                <input
                  id="auth-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="g-input w-full rounded-[14px] px-4 tracking-[0.25em] tabular-nums"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-[14px] p-3 text-[15px] font-medium"
                  style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="g-btn-primary w-full rounded-[14px] text-[17px] cursor-pointer disabled:opacity-60"
              >
                {busy
                  ? 'Ingresando…'
                  : mode === 'login'
                    ? 'Entrar a mi agenda'
                    : 'Crear mi agenda'}
              </button>

              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView('recovery');
                  }}
                  className="w-full min-h-[48px] rounded-[14px] text-[15px] font-semibold cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  ¿Olvidaste tu usuario o PIN?
                </button>
              )}
            </form>

            {isDemoMode && mode === 'login' && (
              <p className="text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
                Modo demo local: <strong>demo</strong> o <strong>demo@miagenda.local</strong> · PIN{' '}
                <strong>1234</strong>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
