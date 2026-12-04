import { FormEvent, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { LoginInput, RegisterInput } from '../types';

interface PinLockScreenProps {
  isDemoMode: boolean;
  onLogin: (input: LoginInput) => Promise<void>;
  onRegister: (input: RegisterInput) => Promise<void>;
}

export function PinLockScreen({ isDemoMode, onLogin, onRegister }: PinLockScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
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
        await onLogin({ username, pin });
      } else {
        await onRegister({ username, pin, salonName });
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
                Usuario
              </label>
              <input
                id="auth-username"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isDemoMode ? 'Ej. demo' : 'Ej. marta.salon'}
                className="g-input w-full rounded-[14px] px-4"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-pin" className="text-[15px] font-semibold block">
                PIN (4 a 6 números)
              </label>
              <input
                id="auth-pin"
                type="password"
                inputMode="numeric"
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
              {busy ? 'Ingresando…' : mode === 'login' ? 'Entrar a mi agenda' : 'Crear mi agenda'}
            </button>
          </form>

          {isDemoMode && mode === 'login' && (
            <p className="text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
              Modo demo local: usuario <strong>demo</strong> · PIN <strong>1234</strong>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
