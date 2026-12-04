import { useState } from 'react';
import { Check, LogOut, Smartphone } from 'lucide-react';
import { ACCENT_OPTIONS, useTheme } from '../context/ThemeContext';
import { ThemeMode } from '../types';

interface SettingsViewProps {
  accountSalonName: string;
  username: string;
  isDemoMode: boolean;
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
  isDemoMode,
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

  return (
    <div className="space-y-4">
      <div className="g-card rounded-[20px] p-4 space-y-2">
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

      <div className="g-card rounded-[20px] p-4 space-y-4">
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
                  className="min-h-[48px] rounded-[14px] text-[15px] font-semibold cursor-pointer transition-colors"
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
                  className="min-h-[76px] flex flex-col items-center justify-center gap-1.5 py-2 px-1 rounded-[14px] cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                  }}
                >
                  <span
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white"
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

      <div className="g-card rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between text-[15px]">
          <span style={{ color: 'var(--text-secondary)' }}>Usuario</span>
          <span className="font-semibold">@{username}</span>
        </div>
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
          className="w-full min-h-[48px] rounded-[14px] flex items-center justify-center gap-2 font-semibold text-[15px] cursor-pointer"
          style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );
}
