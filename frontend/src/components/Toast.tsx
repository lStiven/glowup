import { AnimatePresence, motion } from 'framer-motion';

interface ToastProps {
  message: string | null;
  hasMobileCtaBar?: boolean;
  onUndo?: () => void;
}

export function Toast({ message, hasMobileCtaBar = false, onUndo }: ToastProps) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.18 }}
          className={`fixed ${
            hasMobileCtaBar ? 'bottom-[152px] lg:bottom-6' : 'bottom-[84px] lg:bottom-6'
          } left-4 right-4 lg:left-auto lg:right-6 lg:min-w-[320px] lg:max-w-[420px] z-50 rounded-[16px] px-4 py-3 flex items-center justify-between gap-3`}
          style={{
            backgroundColor: 'var(--text-primary)',
            color: 'var(--bg-surface)',
            boxShadow: 'var(--elevated-shadow)',
          }}
        >
          <span className="text-[15px] font-medium leading-snug">{message}</span>
          {onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="min-h-[48px] px-3.5 rounded-[10px] text-[14px] font-bold shrink-0 cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-on)',
              }}
            >
              Deshacer
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
