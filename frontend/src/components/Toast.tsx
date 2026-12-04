import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';

interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ opacity: 0, y: -16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.96 }}
          className="fixed top-4 inset-x-0 z-50 flex justify-center px-4 pointer-events-none safe-top"
        >
          <div className="bg-[#24172D] text-white text-[14px] font-semibold px-4 py-2.5 rounded-full shadow-xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#C6AEE8]" />
            <span>{message}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
