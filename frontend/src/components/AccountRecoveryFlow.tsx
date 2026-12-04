import { FormEvent, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Mail, RefreshCw, UserCheck } from 'lucide-react';
import { api } from '../api/client';

interface AccountRecoveryFlowProps {
  initialEmail: string;
  isDemoMode: boolean;
  onBackToLogin: (prefillIdentifier?: string) => void;
  onCompleteReset: (email: string, resetToken: string, newPin: string) => Promise<void>;
}

type RecoveryStep = 'email' | 'code' | 'reset';

const RESEND_SECONDS = 60;

export function AccountRecoveryFlow({
  initialEmail,
  isDemoMode,
  onBackToLogin,
  onCompleteReset,
}: AccountRecoveryFlowProps) {
  const [step, setStep] = useState<RecoveryStep>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState('');
  const [recoveredUsername, setRecoveredUsername] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const sendCode = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await api.requestRecovery(email);
      setInfoMessage(res.message);
      setDemoCode(res.demoCode ?? null);
      setCooldown(RESEND_SECONDS);
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el código.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendCode();
  };

  const handleVerifySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.verifyRecovery(email, code);
      setResetToken(res.resetToken);
      setRecoveredUsername(res.username);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo verificar el código.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4,6}$/.test(newPin)) {
      setError('El nuevo PIN debe tener entre 4 y 6 dígitos numéricos.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('Los PIN no coinciden. Escríbelos igual.');
      return;
    }

    setBusy(true);
    try {
      await onCompleteReset(email, resetToken, newPin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar tu PIN.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="g-card rounded-[24px] p-5 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onBackToLogin(recoveredUsername || undefined)}
          className="min-h-[48px] px-2 -ml-2 rounded-[12px] inline-flex items-center gap-1.5 text-[15px] font-semibold cursor-pointer"
          style={{ color: 'var(--accent)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a entrar</span>
        </button>
        <span className="text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
          {step === 'email' ? 'Paso 1 de 3' : step === 'code' ? 'Paso 2 de 3' : 'Paso 3 de 3'}
        </span>
      </div>

      {step === 'email' && (
        <form onSubmit={handleRequestSubmit} className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[22px] font-semibold flex items-center gap-2">
              <Mail className="w-5 h-5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>Recupera tu cuenta</span>
            </h2>
            <p className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              Escribe tu correo asociado y te enviaremos un código de 6 dígitos para ver tu usuario
              o cambiar tu PIN.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="recovery-email" className="text-[15px] font-semibold block">
              Correo de recuperación
            </label>
            <input
              id="recovery-email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
              className="g-input w-full rounded-[14px] px-4"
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
            {busy ? 'Enviando código…' : 'Enviar código'}
          </button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={handleVerifySubmit} className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[22px] font-semibold">Ingresa tu código</h2>
            {infoMessage && (
              <p className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                {infoMessage}
              </p>
            )}
          </div>

          {isDemoMode && demoCode && (
            <div
              className="rounded-[14px] p-3 text-[14px] font-medium"
              style={{ backgroundColor: 'var(--warning-bg)', color: 'var(--warning-text)' }}
            >
              Modo demo local: tu código es <strong className="tabular-nums">{demoCode}</strong>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="recovery-code" className="text-[15px] font-semibold block">
              Código de 6 dígitos
            </label>
            <input
              id="recovery-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="g-input w-full rounded-[14px] px-4 text-center tracking-[0.35em] tabular-nums font-semibold"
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
            {busy ? 'Verificando…' : 'Verificar código'}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={() => void sendCode()}
              className="g-btn-secondary rounded-[14px] px-3 text-[14px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>{cooldown > 0 ? `Reenviar (${cooldown}s)` : 'Reenviar código'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep('email');
                setCode('');
                setError(null);
                setDemoCode(null);
              }}
              className="g-btn-secondary rounded-[14px] px-3 text-[14px] cursor-pointer disabled:opacity-50"
            >
              Cambiar correo
            </button>
          </div>
        </form>
      )}

      {step === 'reset' && (
        <div className="space-y-4">
          <div
            className="rounded-[16px] p-4 space-y-2"
            style={{ backgroundColor: 'var(--success-bg)', color: 'var(--success-text)' }}
          >
            <div className="flex items-center gap-2 text-[14px] font-semibold">
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>¡Código verificado!</span>
            </div>
            <p className="text-[15px]">
              Tu usuario es <strong className="font-bold">@{recoveredUsername}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={() => onBackToLogin(recoveredUsername)}
            className="g-btn-secondary w-full rounded-[14px] px-4 text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Ya recordé mi PIN · Volver a entrar</span>
          </button>

          <form onSubmit={handleResetSubmit} className="space-y-4 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-2 text-[15px] font-semibold">
              <KeyRound className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>O crea un nuevo PIN ahora</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="recovery-new-pin" className="text-[15px] font-semibold block">
                Nuevo PIN (4 a 6 números)
              </label>
              <input
                id="recovery-new-pin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="g-input w-full rounded-[14px] px-4 tracking-[0.25em] tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="recovery-confirm-pin" className="text-[15px] font-semibold block">
                Repite el nuevo PIN
              </label>
              <input
                id="recovery-confirm-pin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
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
              {busy ? 'Guardando PIN…' : 'Guardar nuevo PIN y entrar'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
