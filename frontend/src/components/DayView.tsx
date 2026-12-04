import { AnimatePresence, motion } from 'framer-motion';
import { CalendarHeart, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Appointment } from '../types';
import {
  addDaysISO,
  formatLongDateES,
  getRelativeDayLabel,
  getShortWeekdayAndDay,
  getTodayISO,
  getWeekDatesISO,
} from '../utils/dates';
import { AppointmentCard } from './AppointmentCard';

interface DayViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  appointments: Appointment[];
  onSelectAppointment: (appointment: Appointment) => void;
  onQuickCreate: (date: string) => void;
}

export function DayView({
  selectedDate,
  onSelectDate,
  appointments,
  onSelectAppointment,
  onQuickCreate,
}: DayViewProps) {
  const today = getTodayISO();
  const weekDates = getWeekDatesISO(selectedDate);

  const dayAppointments = appointments
    .filter((a) => a.date === selectedDate)
    .sort((a, b) => a.time.localeCompare(b.time));

  const activeCount = dayAppointments.filter((a) => a.status !== 'cancelled').length;
  const relLabel = getRelativeDayLabel(selectedDate);
  const longDate = formatLongDateES(selectedDate);

  const countsByDate = new Map<string, number>();
  for (const appt of appointments) {
    if (appt.status === 'cancelled') continue;
    countsByDate.set(appt.date, (countsByDate.get(appt.date) ?? 0) + 1);
  }

  return (
    <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
      {/* Date header & arrows */}
      <div className="bg-white rounded-[24px] border border-[#EAE1F5] p-4 shadow-pearl lg:col-span-5 lg:sticky lg:top-32">
        <div className="flex items-center justify-between gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => onSelectDate(addDaysISO(selectedDate, -1))}
            aria-label="Día anterior"
            className="w-12 h-12 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center active:bg-[#E7DBF6] cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-6 h-6" />
          </motion.button>

          <div className="text-center flex-1 min-w-0">
            <div className="flex items-center justify-center gap-2">
              <span className="font-display text-2xl font-semibold text-[#24172D]">
                {relLabel}
              </span>
              {selectedDate !== today && (
                <button
                  type="button"
                  onClick={() => onSelectDate(today)}
                  className="text-xs font-bold text-[#5B3272] bg-[#F2EBFA] border border-[#DFD2F2] px-2.5 py-1 rounded-full cursor-pointer active:scale-95 transition-transform"
                >
                  Ir a hoy
                </button>
              )}
            </div>
            <p className="text-[14px] text-[#665574] capitalize mt-0.5 truncate">{longDate}</p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => onSelectDate(addDaysISO(selectedDate, 1))}
            aria-label="Día siguiente"
            className="w-12 h-12 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center active:bg-[#E7DBF6] cursor-pointer shrink-0"
          >
            <ChevronRight className="w-6 h-6" />
          </motion.button>
        </div>

        {/* 7-day quick strip */}
        <div className="grid grid-cols-7 gap-1.5 mt-4">
          {weekDates.map((d) => {
            const { weekdayShort, dayNumber } = getShortWeekdayAndDay(d);
            const isSelected = d === selectedDate;
            const isToday = d === today;
            const hasAppts = (countsByDate.get(d) ?? 0) > 0;

            return (
              <motion.button
                key={d}
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => onSelectDate(d)}
                className={`min-h-[62px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer border ${
                  isSelected
                    ? 'bg-[#5B3272] text-white border-[#5B3272] shadow-plum-lg'
                    : isToday
                    ? 'bg-[#F2EBFA] text-[#5B3272] border-[#C9B3E8]'
                    : 'bg-[#FAF8FC] text-[#24172D] border-transparent hover:bg-[#F2EBFA]'
                }`}
              >
                <span
                  className={`text-[11px] font-semibold uppercase ${
                    isSelected ? 'text-[#E7DDF5]' : 'text-[#665574]'
                  }`}
                >
                  {weekdayShort}
                </span>
                <span className="text-[16px] font-bold tabular-nums leading-none">
                  {dayNumber}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    hasAppts
                      ? isSelected
                        ? 'bg-white'
                        : 'bg-[#9E7EC8]'
                      : 'bg-transparent'
                  }`}
                />
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4 lg:col-span-7">
        {/* Summary bar */}
      <div className="flex items-center justify-between px-1">
        <p className="text-[15px] font-semibold text-[#665574]">
          {activeCount === 0
            ? 'Sin citas programadas'
            : activeCount === 1
            ? '1 cita programada'
            : `${activeCount} citas programadas`}
        </p>
        <button
          type="button"
          onClick={() => onQuickCreate(selectedDate)}
          className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#5B3272] bg-[#F2EBFA] border border-[#DFD2F2] px-3.5 py-2 rounded-full active:scale-95 transition-transform cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Agendar
        </button>
      </div>

      {/* Timeline list */}
      <AnimatePresence mode="popLayout">
        {dayAppointments.length > 0 ? (
          <div className="space-y-3">
            {dayAppointments.map((appt, index) => (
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
            key="empty-day"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="bg-white rounded-[24px] border border-[#EAE1F5] p-8 text-center shadow-pearl"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F2EBFA] flex items-center justify-center mb-3">
              <CalendarHeart className="w-7 h-7 text-[#5B3272]" />
            </div>
            <h3 className="font-display text-xl font-semibold text-[#24172D]">
              Día libre para ti
            </h3>
            <p className="text-[15px] text-[#665574] mt-1 max-w-[260px] mx-auto">
              No tienes clientas anotadas para este día todavía.
            </p>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => onQuickCreate(selectedDate)}
              className="mt-5 min-h-[48px] px-6 rounded-2xl bg-[#5B3272] text-white font-semibold text-[16px] shadow-plum-lg inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              Agendar una cita
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
}
