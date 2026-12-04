import { ViewMode } from '../types';

interface SegmentedControlProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  hideMonth?: boolean;
}

const OPTIONS: { id: ViewMode; label: string }[] = [
  { id: 'day', label: 'Día' },
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mes' },
];

export function SegmentedControl({ value, onChange, hideMonth = false }: SegmentedControlProps) {
  const visible = hideMonth ? OPTIONS.filter((o) => o.id !== 'month') : OPTIONS;

  return (
    <div
      role="tablist"
      aria-label="Vista de agenda"
      className={`p-1 rounded-[14px] grid gap-1 ${hideMonth ? 'grid-cols-2 max-w-[260px]' : 'grid-cols-3'}`}
      style={{ backgroundColor: 'var(--bg-subtle)' }}
    >
      {visible.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className="min-h-[48px] rounded-[11px] text-[15px] font-semibold cursor-pointer transition-all"
            style={{
              backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
              color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
              boxShadow: active ? 'var(--card-shadow)' : 'none',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
