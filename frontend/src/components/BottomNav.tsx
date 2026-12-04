import { motion } from 'framer-motion';
import { CalendarDays, Plus, Users } from 'lucide-react';
import { NavTab } from '../types';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onNewAppointment: () => void;
}

export function BottomNav({ activeTab, onSelectTab, onNewAppointment }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegación principal"
      className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/90 backdrop-blur-lg border-t border-[#EAE1F5] safe-bottom"
    >
      <div className="max-w-md mx-auto px-4 pt-2 pb-1 flex items-center justify-around gap-2">
        <button
          type="button"
          onClick={() => onSelectTab('agenda')}
          className={`flex-1 min-h-[52px] rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
            activeTab === 'agenda' ? 'text-[#5B3272]' : 'text-[#7C6D8A]'
          }`}
        >
          <CalendarDays className="w-6 h-6" strokeWidth={activeTab === 'agenda' ? 2.4 : 1.9} />
          <span className="text-[12px] font-bold">Agenda</span>
        </button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          onClick={onNewAppointment}
          className="-mt-6 min-h-[56px] px-6 rounded-full bg-[#5B3272] hover:bg-[#452459] text-white font-bold text-[16px] shadow-plum-lg flex items-center justify-center gap-2 cursor-pointer border-4 border-[#FAF8FC]"
        >
          <Plus className="w-5 h-5" strokeWidth={2.6} />
          Nueva cita
        </motion.button>

        <button
          type="button"
          onClick={() => onSelectTab('clients')}
          className={`flex-1 min-h-[52px] rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
            activeTab === 'clients' ? 'text-[#5B3272]' : 'text-[#7C6D8A]'
          }`}
        >
          <Users className="w-6 h-6" strokeWidth={activeTab === 'clients' ? 2.4 : 1.9} />
          <span className="text-[12px] font-bold">Clientas</span>
        </button>
      </div>
    </nav>
  );
}
