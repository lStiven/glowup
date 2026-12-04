import { motion } from 'framer-motion';
import { ViewMode } from '../types';

interface SegmentedControlProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

const OPTIONS: { value: ViewMode; label: string }[] = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
];

export function SegmentedControl({ value, onChange }: SegmentedControlProps) {
  return (
    <div
      role="tablist"
      aria-label="Vista de agenda"
      className="grid grid-cols-3 p-1 rounded-2xl bg-[#F2EBFA] border border-[#E3D6F3]"
    >
      {OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative min-h-[44px] rounded-xl text-[15px] font-semibold transition-colors cursor-pointer ${
              active ? 'text-[#24172D]' : 'text-[#665574]'
            }`}
          >
            {active && (
              <motion.span
                layoutId="agenda-view-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-white shadow-pearl border border-[#EAE1F5]"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
