import { CalendarDays, Scissors, Users, Wallet } from 'lucide-react';
import { NavTab } from '../types';

interface BottomNavProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
}

const ITEMS: {
  id: Exclude<NavTab, 'settings'>;
  label: string;
  icon: typeof CalendarDays;
}[] = [
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'clients', label: 'Clientes', icon: Users },
  { id: 'services', label: 'Servicios', icon: Scissors },
  { id: 'income', label: 'Ingresos', icon: Wallet },
];

export function BottomNav({ activeTab, onChangeTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegación principal"
      className="lg:hidden shrink-0 grid grid-cols-4 border-t px-2 pt-1.5 safe-bottom"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChangeTab(item.id)}
            aria-current={active ? 'page' : undefined}
            className="min-h-[54px] rounded-[14px] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
            style={{
              color: active ? 'var(--accent)' : 'var(--text-muted)',
              backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
            }}
          >
            <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.2 : 1.8} />
            <span className="text-[12px] font-semibold leading-none">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
