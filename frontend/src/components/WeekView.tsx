import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Appointment } from '../types';
import {
  addDaysISO,
  formatLongDateES,
  formatWeekRangeES,
  getTodayISO,
  getWeekDatesISO,
} from '../utils/dates';
import { EASE_FLUID } from '../utils/motion';
import { AppointmentCard } from './AppointmentCard';

interface WeekViewProps {
  selectedDate: string;
  appointments: Appointment[];
  selectedAppointmentId?: string | null;
  onChangeDate: (date: string) => void;
  onSelectAppointment: (appointment: Appointment) => void;
  onOpenDay: (date: string) => void;
}

export function WeekView({
  selectedDate,
  appointments,
  selectedAppointmentId,
  onChangeDate,
  onSelectAppointment,
  onOpenDay,
}: WeekViewProps) {
  const today = getTodayISO();
  const weekDates = getWeekDatesISO(selectedDate);
  const weekRange = formatWeekRangeES(weekDates);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Semana anterior"
          onClick={() => onChangeDate(addDaysISO(selectedDate, -7))}
          className="g-btn-secondary w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="text-center flex-1">
          <div className="text-[18px] font-bold">{weekRange}</div>
          {!weekDates.includes(today) && (
            <button
              type="button"
              onClick={() => onChangeDate(today)}
              className="mt-1 min-h-[48px] px-4 rounded-full text-[13px] font-bold cursor-pointer transition-all duration-200 hover:shadow-sm active:scale-95"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              Esta semana
            </button>
          )}
        </div>

        <button
          type="button"
          aria-label="Semana siguiente"
          onClick={() => onChangeDate(addDaysISO(selectedDate, 7))}
          className="g-btn-secondary w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <motion.div
        key={weekDates[0]}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: EASE_FLUID }}
        className="space-y-4"
      >
        {weekDates.map((dateISO) => {
          const dayAppts = appointments
            .filter((a) => a.date === dateISO && a.status !== 'cancelled')
            .sort((a, b) => a.time.localeCompare(b.time));
          const isToday = dateISO === today;

          return (
            <section key={dateISO} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => onOpenDay(dateISO)}
                  className="min-h-[48px] text-[15px] font-bold cursor-pointer hover:underline text-left"
                  style={{ color: isToday ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  {formatLongDateES(dateISO)} {isToday ? '· Hoy' : ''}
                </button>
                <span className="text-[13px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  {dayAppts.length} {dayAppts.length === 1 ? 'cita' : 'citas'}
                </span>
              </div>

              {dayAppts.length > 0 ? (
                <div className="space-y-2.5">
                  {dayAppts.map((appt) => (
                    <AppointmentCard
                      key={appt.id}
                      appointment={appt}
                      selected={selectedAppointmentId === appt.id}
                      onSelect={onSelectAppointment}
                    />
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenDay(dateISO)}
                  className="w-full text-left rounded-[14px] px-4 py-3 text-[14px] cursor-pointer border border-transparent transition-all duration-200 hover:border-[var(--border-hover)] hover:shadow-sm active:scale-[0.99]"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  Día libre
                </button>
              )}
            </section>
          );
        })}
      </motion.div>
    </div>
  );
}
