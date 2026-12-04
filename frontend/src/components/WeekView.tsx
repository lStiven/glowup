import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Appointment } from '../types';
import {
  addDaysISO,
  formatLongDateES,
  formatTime12h,
  formatWeekRangeES,
  getRelativeDayLabel,
  getTodayISO,
  getWeekDatesISO,
} from '../utils/dates';

interface WeekViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  appointments: Appointment[];
  onSelectAppointment: (appointment: Appointment) => void;
  onQuickCreate: (date: string) => void;
}

export function WeekView({
  selectedDate,
  onSelectDate,
  appointments,
  onSelectAppointment,
  onQuickCreate,
}: WeekViewProps) {
  const today = getTodayISO();
  const weekDates = getWeekDatesISO(selectedDate);
  const weekRangeLabel = formatWeekRangeES(weekDates);

  const byDate = new Map<string, Appointment[]>();
  for (const d of weekDates) byDate.set(d, []);
  for (const appt of appointments) {
    const list = byDate.get(appt.date);
    if (list) list.push(appt);
  }
  for (const list of byDate.values()) {
    list.sort((a, b) => a.time.localeCompare(b.time));
  }

  return (
    <div className="space-y-4">
      {/* Week navigator */}
      <div className="bg-white rounded-[24px] border border-[#EAE1F5] p-4 shadow-pearl flex items-center justify-between gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => onSelectDate(addDaysISO(selectedDate, -7))}
          aria-label="Semana anterior"
          className="w-12 h-12 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center active:bg-[#E7DBF6] cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-6 h-6" />
        </motion.button>

        <div className="text-center flex-1 min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-[#9E7EC8]">
            Vista semanal
          </p>
          <h2 className="font-display text-xl font-semibold text-[#24172D] capitalize truncate">
            {weekRangeLabel}
          </h2>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => onSelectDate(addDaysISO(selectedDate, 7))}
          aria-label="Semana siguiente"
          className="w-12 h-12 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center active:bg-[#E7DBF6] cursor-pointer shrink-0"
        >
          <ChevronRight className="w-6 h-6" />
        </motion.button>
      </div>

      {/* 7 day cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {weekDates.map((date) => {
          const dayAppts = byDate.get(date) ?? [];
          const isToday = date === today;
          const rel = getRelativeDayLabel(date);
          const full = formatLongDateES(date);

          return (
            <motion.div
              key={date}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`bg-white rounded-[22px] border p-4 shadow-pearl ${
                isToday ? 'border-[#9E7EC8] ring-2 ring-[#F2EBFA]' : 'border-[#EAE1F5]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectDate(date)}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[17px] font-bold text-[#24172D]">{rel}</span>
                    {isToday && (
                      <span className="text-[11px] font-bold uppercase tracking-wide bg-[#5B3272] text-white px-2 py-0.5 rounded-full">
                        Hoy
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-[#665574] capitalize">{full}</p>
                </button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={() => onQuickCreate(date)}
                  aria-label={`Agendar cita el ${full}`}
                  className="w-11 h-11 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center active:bg-[#E7DBF6] cursor-pointer shrink-0"
                >
                  <Plus className="w-5 h-5" />
                </motion.button>
              </div>

              {dayAppts.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {dayAppts.map((appt) => {
                    const cancelled = appt.status === 'cancelled';
                    const completed = appt.status === 'completed';
                    return (
                      <button
                        key={appt.id}
                        type="button"
                        onClick={() => onSelectAppointment(appt)}
                        className={`w-full text-left min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform ${
                          cancelled
                            ? 'bg-[#FAF8FC] border-[#EFE5EC] opacity-60'
                            : completed
                            ? 'bg-[#F5FBF8] border-[#CBE7DC]'
                            : 'bg-[#FAF8FC] border-[#EAE1F5]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-[14px] font-bold text-[#5B3272] tabular-nums shrink-0">
                            {formatTime12h(appt.time)}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`text-[15px] font-bold truncate ${
                                cancelled ? 'line-through text-[#665574]' : 'text-[#24172D]'
                              }`}
                            >
                              {appt.clientName}
                            </p>
                            <p className="text-[13px] text-[#665574] truncate">
                              {appt.services.join(' · ')}
                            </p>
                          </div>
                        </div>
                        {completed && (
                          <span className="text-[11px] font-bold text-[#276951] bg-[#E7F5EE] px-2 py-0.5 rounded-full shrink-0">
                            Lista
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 text-[14px] text-[#8E7EA0]">Sin citas</p>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
