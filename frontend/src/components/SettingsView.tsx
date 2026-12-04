import { FormEvent, useState } from 'react';
import { Check, LogOut, Mail, Smartphone } from 'lucide-react';
import { ACCENT_OPTIONS, useTheme } from '../context/ThemeContext';
import { ServiceItem, ServiceItemInput, ThemeMode, UpdateEmailInput } from '../types';
import { ServicesCatalog } from './ServicesCatalog';

interface SettingsViewProps {
  accountSalonName: string;
  username: string;
  email?: string;
  isDemoMode: boolean;
  services: ServiceItem[];
  onSaveService: (input: ServiceItemInput, id?: string) => Promise<void>;
  onDeleteService: (id: string) => Promise<void>;
  onUpdateEmail: (input: UpdateEmailInput) => Promise<void>;
  onOpenInstallGuide: () => void;
  onLogout: () => void;
}

const THEME_OPTIONS: { id: ThemeMode; label: string }[] = [
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'system', label: 'Automático' },
];

export function SettingsView({
  accountSalonName,
  username,
  email,
  isDemoMode,
  services,
  onSaveService,
  onDeleteService,
  onUpdateEmail,
  onOpenInstallGuide,
  onLogout,
}: SettingsViewProps) {
  const {
    themeMode,
    accent,
    salonNameOverride,
    setThemeMode,
    setAccent,
    setSalonNameOverride,
  } = useTheme();
  const [draftSalonName, setDraftSalonName] = useState(
    () => salonNameOverride || accountSalonName
  );
  const [editingEmail, setEditingEmail] = useState(false);
  const [draftEmail, setDraftEmail] = useState(email ?? '');
  const [currentPin, setCurrentPin] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [savingEmail, setSavingEmail] = useState(false);

  const handleSaveEmail = async (e: FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setSavingEmail(true);
    try {
      await onUpdateEmail({ email: draftEmail, currentPin });
      setEditingEmail(false);
      setCurrentPin('');
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'No se pudo actualizar el correo.');
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <div className="space-y-4">
      <ServicesCatalog services={services} onSave={onSaveService} onDelete={onDeleteService} />

      <div className="g-card g-card-soft rounded-[20px] p-4 space-y-2">
        <label htmlFor="settings-salon-name" className="text-[15px] font-semibold block">
          Nombre de tu salón o agenda
        </label>
        <input
          id="settings-salon-name"
          type="text"
          value={draftSalonName}
          onChange={(e) => {
            const nextVal = e.target.value;
            setDraftSalonName(nextVal);
            setSalonNameOverride(nextVal);
          }}
          placeholder={accountSalonName}
          className="g-input w-full rounded-[14px] px-4"
        />
        <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
          Se muestra arriba en tu agenda (si queda vacío usa «{accountSalonName}»).
        </p>
      </div>

      <div className="g-card g-card-soft rounded-[20px] p-4 space-y-4">
        <div>
          <div className="text-[15px] font-semibold mb-2">Tema</div>
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map((opt) => {
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setThemeMode(opt.id)}
                  className="min-h-[48px] rounded-[14px] text-[15px] font-semibold cursor-pointer transition-all duration-200 hover:shadow-sm active:scale-[0.98]"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-primary)',
                    border: active ? '1.5px solid var(--accent)' : '1.5px solid transparent',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[15px] font-semibold mb-2.5">Color principal</div>
          <div className="grid grid-cols-5 gap-2">
            {ACCENT_OPTIONS.map((opt) => {
              const active = accent === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccent(opt.id)}
                  aria-label={`Color ${opt.label}`}
                  aria-pressed={active}
                  className="group min-h-[76px] flex flex-col items-center justify-center gap-1.5 py-2 px-1 rounded-[14px] cursor-pointer transition-all duration-200 hover:bg-[var(--bg-subtle)] active:scale-[0.97]"
                  style={{
                    backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                  }}
                >
                  <span
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white transition-transform duration-200 group-hover:scale-105 shadow-sm"
                    style={{
                      backgroundColor: opt.swatch,
                      boxShadow: active
                        ? `0 0 0 2px var(--bg-surface), 0 0 0 4px ${opt.swatch}`
                        : 'none',
                    }}
                  >
                    {active && <Check className="w-5 h-5" strokeWidth={2.5} />}
                  </span>
                  <span className="text-[12px] font-semibold text-center leading-tight">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="g-card g-card-soft rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between text-[15px]">
          <span style={{ color: 'var(--text-secondary)' }}>Usuario</span>
          <span className="font-semibold">@{username}</span>
        </div>

        <div className="flex items-center justify-between gap-2 text-[15px]">
          <span style={{ color: 'var(--text-secondary)' }}>Correo</span>
          <span className="font-semibold truncate text-right">
            {email || 'Sin correo asociado'}
          </span>
        </div>

        {!email && !editingEmail && (
          <div
            className="rounded-[12px] px-3 py-2 text-[13px] font-medium"
            style={{ backgroundColor: 'var(--warning-bg)', color: 'var(--warning-text)' }}
          >
            Asocia un correo para poder recuperar tu usuario o PIN en otro dispositivo.
          </div>
        )}

        {editingEmail ? (
          <form
            onSubmit={handleSaveEmail}
            className="space-y-3 pt-2 border-t"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="space-y-1.5">
              <label htmlFor="settings-email" className="text-[14px] font-semibold block">
                Correo de recuperación
              </label>
              <input
                id="settings-email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                value={draftEmail}
                onChange={(e) => setDraftEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="g-input w-full rounded-[14px] px-4"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-email-pin" className="text-[14px] font-semibold block">
                Confirma con tu PIN actual
              </label>
              <input
                id="settings-email-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="g-input w-full rounded-[14px] px-4 tracking-[0.25em] tabular-nums"
              />
            </div>

            {emailError && (
              <div
                role="alert"
                className="rounded-[12px] p-2.5 text-[14px] font-medium"
                style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
              >
                {emailError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={savingEmail}
                onClick={() => {
                  setEditingEmail(false);
                  setDraftEmail(email ?? '');
                  setCurrentPin('');
                  setEmailError(null);
                }}
                className="g-btn-secondary rounded-[14px] text-[15px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEmail}
                className="g-btn-primary rounded-[14px] text-[15px] cursor-pointer disabled:opacity-60"
              >
                {savingEmail ? 'Guardando…' : 'Guardar correo'}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftEmail(email ?? '');
              setCurrentPin('');
              setEmailError(null);
              setEditingEmail(true);
            }}
            className="g-btn-secondary w-full rounded-[14px] flex items-center justify-center gap-2 text-[15px] cursor-pointer"
          >
            <Mail className="w-4 h-4" />
            <span>{email ? 'Cambiar correo de recuperación' : 'Agregar correo de recuperación'}</span>
          </button>
        )}

        {isDemoMode && (
          <div
            className="rounded-[12px] px-3 py-2 text-[13px] font-medium"
            style={{ backgroundColor: 'var(--warning-bg)', color: 'var(--warning-text)' }}
          >
            Modo demostración local (sin servidor conectado).
          </div>
        )}
        <button
          type="button"
          onClick={onOpenInstallGuide}
          className="g-btn-secondary w-full rounded-[14px] flex items-center justify-center gap-2 text-[15px] cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          <span>Cómo instalar en el iPhone</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[48px] rounded-[14px] flex items-center justify-center gap-2 font-semibold text-[15px] cursor-pointer transition-all duration-200 hover:brightness-95 active:scale-[0.99]"
          style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );
}
