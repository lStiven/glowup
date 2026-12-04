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
            className="absolute inset-0 bg-[#24172D]/35 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: '100%', opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.7 }}
            transition={{ type: 'spring', damping: 30, stiffness: 330 }}
            className="relative w-full max-w-md bg-[#FAF8FC] rounded-t-[30px] sm:rounded-[30px] border-t sm:border border-[#EAE1F5] p-5 pb-7 safe-bottom shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-[#DFD2F2] rounded-full mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center">
                  <Smartphone className="w-5 h-5" />
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#24172D]">
                  Usar como App en iPhone
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="w-11 h-11 rounded-full bg-white border border-[#EAE1F5] text-[#665574] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-white rounded-[22px] border border-[#EAE1F5] p-4 shadow-pearl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#5B3272] text-white font-bold flex items-center justify-center shrink-0">
                  1
                </div>
                <p className="text-[15px] text-[#24172D] pt-1">
                  Abre esta página en <strong>Safari</strong> en el iPhone.
                </p>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#5B3272] text-white font-bold flex items-center justify-center shrink-0">
                  2
                </div>
                <p className="text-[15px] text-[#24172D] pt-1 flex items-center gap-1.5 flex-wrap">
                  Toca el botón <strong>Compartir</strong>
                  <Share className="w-4 h-4 text-[#5B3272] inline" /> abajo en la pantalla.
                </p>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#5B3272] text-white font-bold flex items-center justify-center shrink-0">
                  3
                </div>
                <p className="text-[15px] text-[#24172D] pt-1 flex items-center gap-1.5 flex-wrap">
                  Elige <strong>“Añadir a pantalla de inicio”</strong>
                  <PlusSquare className="w-4 h-4 text-[#5B3272] inline" /> y toca <strong>Añadir</strong>.
                </p>
              </div>
            </div>

            {isDemoMode && (
              <p className="mt-3 text-[13px] text-[#665574] bg-[#F2EBFA] border border-[#DFD2F2] rounded-2xl px-4 py-2.5">
                Actualmente estás viendo el <strong>modo demo local</strong> (guardado en este teléfono). Al conectar tu backend AWS, las citas se sincronizarán en la nube.
              </p>
            )}

            <div className="mt-4 flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-white border border-[#EAE1F5] text-[14px] text-[#665574]">
              <span className="flex items-center gap-2 truncate">
                <User className="w-4 h-4 text-[#5B3272] shrink-0" />
                Sesión iniciada como <strong className="text-[#24172D]">@{username}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="mt-3 w-full min-h-[48px] rounded-2xl bg-white border border-[#DFD2F2] text-[#5B3272] font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer"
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
