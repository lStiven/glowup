import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Appointment } from '../types';
import {
  WEEKDAYS_INITIAL_MON_FIRST,
  addMonthsISO,
  formatLongDateES,
  formatMonthTitleES,
  getMonthGridDates,
  getTodayISO,
  parseLocalDate,
} from '../utils/dates';
import { AppointmentCard } from './AppointmentCard';

interface MonthViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  appointments: Appointment[];
  onSelectAppointment: (appointment: Appointment) => void;
  onQuickCreate: (date: string) => void;
}

export function MonthView({
  selectedDate,
  onSelectDate,
  appointments,
  onSelectAppointment,
  onQuickCreate,
}: MonthViewProps) {
  const today = getTodayISO();
  const parsed = parseLocalDate(selectedDate);
  const year = parsed.getFullYear();
  const monthIndex0 = parsed.getMonth();

  const gridCells = getMonthGridDates(year, monthIndex0);
  const monthTitle = formatMonthTitleES(year, monthIndex0);

  const countByDate = new Map<string, number>();
  for (const appt of appointments) {
    if (appt.status === 'cancelled') continue;
    countByDate.set(appt.date, (countByDate.get(appt.date) ?? 0) + 1);
  }

  const selectedDayAppts = appointments
    .filter((a) => a.date === selectedDate)
    .sort((a, b) => a.time.localeCompare(b.time));

  return (
    <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
      {/* Month card */}
      <div className="bg-white rounded-[24px] border border-[#EAE1F5] p-4 md:p-5 shadow-pearl lg:col-span-7">
        <div className="flex items-center justify-between gap-2 mb-4">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => onSelectDate(addMonthsISO(selectedDate, -1))}
            aria-label="Mes anterior"
            className="w-12 h-12 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center active:bg-[#E7DBF6] cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </motion.button>

          <h2 className="font-display text-2xl font-semibold text-[#24172D]">{monthTitle}</h2>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => onSelectDate(addMonthsISO(selectedDate, 1))}
            aria-label="Mes siguiente"
            className="w-12 h-12 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center active:bg-[#E7DBF6] cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </motion.button>
        </div>

        {/* Weekday initials */}
        <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
          {WEEKDAYS_INITIAL_MON_FIRST.map((label, idx) => (
            <span
              key={idx}
              className="text-[12px] font-bold uppercase text-[#665574] py-1"
            >
              {label}
            </span>
          ))}
        </div>

        {/* Calendar cells */}
        <div className="grid grid-cols-7 gap-1">
          {gridCells.map((cell) => {
            const count = countByDate.get(cell.date) ?? 0;
            const isSelected = cell.date === selectedDate;
            const isToday = cell.date === today;

            return (
              <motion.button
                key={cell.date}
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => onSelectDate(cell.date)}
                className={`min-h-[48px] md:min-h-[64px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer border ${
                  isSelected
                    ? 'bg-[#5B3272] text-white border-[#5B3272] shadow-plum-lg'
                    : isToday
                    ? 'bg-[#F2EBFA] text-[#5B3272] border-[#C9B3E8]'
                    : cell.inCurrentMonth
                    ? 'bg-transparent text-[#24172D] border-transparent hover:bg-[#FAF6FE]'
                    : 'bg-transparent text-[#B4A6C4] border-transparent'
                }`}
              >
                <span className="text-[15px] font-bold tabular-nums leading-none">
                  {cell.dayNumber}
                </span>
                <div className="flex items-center gap-0.5 h-1.5">
                  {count > 0 &&
                    Array.from({ length: Math.min(count, 3) }).map((_, dotIdx) => (
                      <span
                        key={dotIdx}
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-white' : 'bg-[#9E7EC8]'
                        }`}
                      />
                    ))}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Selected day agenda below calendar (or side panel on desktop) */}
      <div className="space-y-3 lg:col-span-5 lg:sticky lg:top-32">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[16px] font-bold text-[#24172D] capitalize">
            {formatLongDateES(selectedDate)}
          </h3>
          <button
            type="button"
            onClick={() => onQuickCreate(selectedDate)}
            className="inline-flex items-center gap-1 text-[14px] font-bold text-[#5B3272] bg-[#F2EBFA] border border-[#DFD2F2] px-3.5 py-2 rounded-full active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Agendar este día
          </button>
        </div>

        <AnimatePresence mode="popLayout">
          {selectedDayAppts.length > 0 ? (
            <div className="space-y-3">
              {selectedDayAppts.map((appt, index) => (
                <AppointmentCard
                  key={appt.id}
                  appointment={appt}
                  onSelect={onSelectAppointment}
                  index={index}
                />
              ))}
            </div>
          ) : (
            <motion.div
              key="empty-month-day"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white rounded-[22px] border border-[#EAE1F5] p-5 text-center text-[15px] text-[#665574]"
            >
              No hay citas para este día.
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
