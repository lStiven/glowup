import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, PlusSquare, Share, Smartphone, User, X } from 'lucide-react';

interface InstallGuideModalProps {
  open: boolean;
  isDemoMode: boolean;
  username: string;
  onClose: () => void;
  onLogout: () => void;
}

export function InstallGuideModal({
  open,
  isDemoMode,
  username,
  onClose,
  onLogout,
}: InstallGuideModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Usar como App en iPhone"
            initial={{ y: '100%', opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.7 }}
            transition={{ type: 'spring', damping: 30, stiffness: 330 }}
            className="relative w-full max-w-md rounded-t-[26px] sm:rounded-[24px] border-t sm:border p-5 pb-7 safe-bottom"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--elevated-shadow)',
              color: 'var(--text-primary)',
            }}
          >
            <div
              className="w-10 h-1.5 rounded-full mx-auto mb-4 sm:hidden"
              style={{ backgroundColor: 'var(--border-subtle)' }}
            />

            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  <Smartphone className="w-5 h-5" />
                </div>
                <h2 className="font-display text-[22px] font-semibold leading-tight">
                  Usar como App en iPhone
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              className="rounded-[20px] border p-4 space-y-4"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-9 h-9 rounded-full font-bold flex items-center justify-center shrink-0 tabular-nums"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-on)',
                  }}
                >
                  1
                </div>
                <p className="text-[15px] pt-1" style={{ color: 'var(--text-primary)' }}>
                  Abre esta página en <strong>Safari</strong> en el iPhone.
                </p>
              </div>

              <div className="flex items-start gap-3">
                <div
                  className="w-9 h-9 rounded-full font-bold flex items-center justify-center shrink-0 tabular-nums"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-on)',
                  }}
                >
                  2
                </div>
                <p
                  className="text-[15px] pt-1 flex items-center gap-1.5 flex-wrap"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Toca el botón <strong>Compartir</strong>
                  <Share className="w-4 h-4 inline" style={{ color: 'var(--accent)' }} /> abajo en
                  la pantalla.
                </p>
              </div>

              <div className="flex items-start gap-3">
                <div
                  className="w-9 h-9 rounded-full font-bold flex items-center justify-center shrink-0 tabular-nums"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-on)',
                  }}
                >
                  3
                </div>
                <p
                  className="text-[15px] pt-1 flex items-center gap-1.5 flex-wrap"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Elige <strong>“Añadir a pantalla de inicio”</strong>
                  <PlusSquare className="w-4 h-4 inline" style={{ color: 'var(--accent)' }} /> y
                  toca <strong>Añadir</strong>.
                </p>
              </div>
            </div>

            {isDemoMode && (
              <p
                className="mt-3 text-[13px] rounded-2xl px-4 py-2.5"
                style={{
                  backgroundColor: 'var(--warning-bg)',
                  color: 'var(--warning-text)',
                }}
              >
                Actualmente estás viendo el <strong>modo demo local</strong> (guardado en este
                teléfono). Al conectar tu backend AWS, las citas se sincronizarán en la nube.
              </p>
            )}

            <div
              className="mt-4 flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border text-[14px]"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <span className="flex items-center gap-2 truncate">
                <User className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                Sesión iniciada como{' '}
                <strong style={{ color: 'var(--text-primary)' }}>@{username}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="mt-3 w-full min-h-[48px] rounded-[14px] font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor: 'var(--danger-bg)',
                color: 'var(--danger-text)',
              }}
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
