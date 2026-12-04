import { FormEvent, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, KeyRound, Sparkles, Store, User } from 'lucide-react';
import { LoginInput, RegisterInput } from '../types';

type AuthMode = 'login' | 'register';

interface PinLockScreenProps {
  isDemoMode: boolean;
  onLogin: (input: LoginInput) => Promise<void>;
  onRegister: (input: RegisterInput) => Promise<void>;
}

export function PinLockScreen({ isDemoMode, onLogin, onRegister }: PinLockScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [salonName, setSalonName] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const defaultTitle = (import.meta.env.VITE_SALON_NAME || 'Mi Agenda').trim();

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
  };

  const handlePinChange = (value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 6);
    setError(null);
    setPin(digitsOnly);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setError('Escribe tu nombre de usuario.');
      return;
    }
    if (pin.length < 4 || pin.length > 6) {
      setError('El PIN debe tener entre 4 y 6 números.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'login') {
        await onLogin({ username: cleanUsername, pin });
      } else {
        await onRegister({
          username: cleanUsername,
          pin,
          salonName: salonName.trim() || undefined,
        });
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : mode === 'login'
            ? 'No se pudo iniciar sesión.'
            : 'No se pudo crear la cuenta.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col justify-center px-5 py-8 safe-top safe-bottom max-w-md mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center text-center mb-6"
      >
        <div className="w-16 h-16 rounded-3xl bg-[#F2EBFA] border border-[#DFD2F2] shadow-pearl flex items-center justify-center mb-3.5">
          <Sparkles className="w-8 h-8 text-[#5B3272]" strokeWidth={1.8} />
        </div>
        <h1 className="font-display text-3xl font-semibold text-[#24172D] tracking-tight">
          {defaultTitle}
        </h1>
        <p className="text-[15px] text-[#665574] mt-1">
          {mode === 'login'
            ? 'Entra con tu usuario y tu PIN'
            : 'Crea tu agenda privada en segundos'}
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white rounded-[28px] border border-[#EAE1F5] shadow-pearl p-5"
      >
        {/* Mode switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#F2EBFA] mb-5">
          <button
            type="button"
            onClick={() => handleModeChange('login')}
            className={`min-h-[48px] rounded-xl text-[15px] font-bold transition-all cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-[#5B3272] shadow-xs'
                : 'text-[#665574] hover:text-[#24172D]'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('register')}
            className={`min-h-[48px] rounded-xl text-[15px] font-bold transition-all cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-[#5B3272] shadow-xs'
                : 'text-[#665574] hover:text-[#24172D]'
            }`}
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Username */}
          <div>
            <label
              htmlFor="auth-username"
              className="block text-[14px] font-semibold text-[#24172D] mb-1.5"
            >
              Nombre de usuario
            </label>
            <div className="relative">
              <User className="w-5 h-5 text-[#8A759C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="ej. marta.salon"
                value={username}
                onChange={(e) => {
                  setError(null);
                  setUsername(e.target.value);
                }}
                disabled={submitting}
                className="w-full min-h-[50px] pl-11 pr-4 rounded-2xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D] placeholder:text-[#9A89A8] focus:outline-none focus:border-[#5B3272] focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Optional Salon Name (Register only) */}
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-salon"
                className="block text-[14px] font-semibold text-[#24172D] mb-1.5"
              >
                Nombre de tu salón{' '}
                <span className="font-normal text-[#665574]">(opcional)</span>
              </label>
              <div className="relative">
                <Store className="w-5 h-5 text-[#8A759C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-salon"
                  type="text"
                  maxLength={60}
                  placeholder="ej. Salón Marta"
                  value={salonName}
                  onChange={(e) => {
                    setError(null);
                    setSalonName(e.target.value);
                  }}
                  disabled={submitting}
                  className="w-full min-h-[50px] pl-11 pr-4 rounded-2xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D] placeholder:text-[#9A89A8] focus:outline-none focus:border-[#5B3272] focus:bg-white transition-colors"
                />
              </div>
            </div>
          )}

          {/* Numeric PIN */}
          <div>
            <label
              htmlFor="auth-pin"
              className="block text-[14px] font-semibold text-[#24172D] mb-1.5"
            >
              PIN numérico (4 a 6 dígitos)
            </label>
            <div className="relative">
              <KeyRound className="w-5 h-5 text-[#8A759C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                maxLength={6}
                placeholder="••••"
                value={pin}
                onChange={(e) => handlePinChange(e.target.value)}
                disabled={submitting}
                className="w-full min-h-[50px] pl-11 pr-12 rounded-2xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] tracking-[0.25em] text-[#24172D] placeholder:text-[#9A89A8] focus:outline-none focus:border-[#5B3272] focus:bg-white transition-colors tabular-nums"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                className="w-12 h-12 absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#665574] cursor-pointer"
              >
                {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-[14px] font-medium text-[#9B4760] bg-[#FDF2F5] border border-[#F4D0DC] rounded-2xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] rounded-2xl bg-[#5B3272] hover:bg-[#4B2760] active:scale-[0.99] text-white font-bold text-[16px] shadow-pearl transition-all disabled:opacity-55 cursor-pointer"
          >
            {submitting
              ? mode === 'login'
                ? 'Abriendo tu agenda...'
                : 'Creando tu cuenta...'
              : mode === 'login'
                ? 'Entrar a mi agenda'
                : 'Crear mi agenda'}
          </button>

          <p className="text-center text-[13px] text-[#665574] pt-0.5">
            Tu sesión quedará guardada en este teléfono y tus clientas solo las ves tú.
          </p>
        </form>
      </motion.div>

      {isDemoMode && (
        <p className="mt-4 text-center text-[13px] font-medium text-[#665574] bg-[#F2EBFA] border border-[#DFD2F2] px-4 py-2.5 rounded-2xl">
          Modo demo local · Usuario: <span className="font-bold text-[#5B3272]">demo</span> · PIN:{' '}
          <span className="font-bold text-[#5B3272]">1234</span>
          <br />
          <span className="text-[12px]">
            También puedes crear otras cuentas para probar que cada agenda es privada.
          </span>
        </p>
      )}
    </div>
  );
}
