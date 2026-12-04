import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Appointment } from '../types';
import {
  addMonthsISO,
  formatLongDateES,
  formatMonthTitleES,
  getMonthGridDates,
  getTodayISO,
  parseLocalDate,
  WEEKDAYS_SHORT_MON_FIRST,
} from '../utils/dates';
import { EASE_FLUID } from '../utils/motion';
import { AppointmentCard } from './AppointmentCard';

interface MonthViewProps {
  selectedDate: string;
  appointments: Appointment[];
  selectedAppointmentId?: string | null;
  compact?: boolean;
  onChangeDate: (date: string) => void;
  onSelectAppointment: (appointment: Appointment) => void;
}

function getDotCount(count: number): number {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  return 3;
}

export function MonthView({
  selectedDate,
  appointments,
  selectedAppointmentId,
  compact = false,
  onChangeDate,
  onSelectAppointment,
}: MonthViewProps) {
  const today = getTodayISO();
  const todayParsed = parseLocalDate(today);
  const parsed = parseLocalDate(selectedDate);
  const year = parsed.getFullYear();
  const monthIndex = parsed.getMonth();

  const isViewingCurrentMonth =
    year === todayParsed.getFullYear() && monthIndex === todayParsed.getMonth();

  const cells = useMemo(() => getMonthGridDates(year, monthIndex), [year, monthIndex]);

  const countByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const appt of appointments) {
      if (appt.status === 'cancelled') continue;
      map.set(appt.date, (map.get(appt.date) ?? 0) + 1);
    }
    return map;
  }, [appointments]);

  const selectedDayAppts = useMemo(
    () =>
      appointments
        .filter((a) => a.date === selectedDate && a.status !== 'cancelled')
        .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, selectedDate]
  );

  return (
    <div className="space-y-4">
      <div className="g-card g-card-soft rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Mes anterior"
            onClick={() => onChangeDate(addMonthsISO(selectedDate, -1))}
            className="g-btn-secondary w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center justify-center gap-2 min-w-0 flex-1">
            <div className="font-display text-[19px] font-semibold text-center truncate">
              {formatMonthTitleES(year, monthIndex)}
            </div>
            {!isViewingCurrentMonth && (
              <button
                type="button"
                onClick={() => onChangeDate(today)}
                className="min-h-[48px] px-3 rounded-full text-[13px] font-bold cursor-pointer shrink-0 transition-all duration-200 hover:shadow-sm active:scale-95"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                Hoy
              </button>
            )}
          </div>

          <button
            type="button"
            aria-label="Mes siguiente"
            onClick={() => onChangeDate(addMonthsISO(selectedDate, 1))}
            className="g-btn-secondary w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div
          className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wide"
          style={{ color: 'var(--text-muted)' }}
        >
          {WEEKDAYS_SHORT_MON_FIRST.map((day) => (
            <div key={day} className="py-1">
              {day}
            </div>
          ))}
        </div>

        <motion.div
          key={`${year}-${monthIndex}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: EASE_FLUID }}
          className="grid grid-cols-7 gap-1"
        >
          {cells.map((cell) => {
            const isSelected = cell.date === selectedDate;
            const isToday = cell.date === today;
            const count = countByDate.get(cell.date) ?? 0;
            const dotCount = getDotCount(count);

            return (
              <button
                key={cell.date}
                type="button"
                onClick={() => onChangeDate(cell.date)}
                aria-label={`${formatLongDateES(cell.date)}, ${count} ${count === 1 ? 'cita' : 'citas'}`}
                className={`min-h-[48px] rounded-[14px] flex flex-col items-center justify-center cursor-pointer transition-all duration-200 tabular-nums active:scale-95 ${
                  !isSelected && !isToday ? 'g-day-cell' : ''
                }`}
                style={{
                  backgroundColor: isSelected
                    ? 'var(--accent)'
                    : isToday
                      ? 'var(--accent-soft)'
                      : 'transparent',
                  color: isSelected
                    ? 'var(--accent-on)'
                    : isToday
                      ? 'var(--accent)'
                      : cell.inCurrentMonth
                        ? 'var(--text-primary)'
                        : 'var(--text-muted)',
                  opacity: cell.inCurrentMonth || isSelected || isToday ? 1 : 0.4,
                  border:
                    isToday && !isSelected
                      ? '1.5px solid var(--accent)'
                      : '1.5px solid transparent',
                  boxShadow: isSelected ? '0 6px 14px -4px rgba(0, 0, 0, 0.25)' : 'none',
                }}
              >
                <span className={`text-[15px] leading-none ${isSelected || isToday ? 'font-bold' : 'font-semibold'}`}>
                  {cell.dayNumber}
                </span>
                <span className="h-2 flex items-center justify-center gap-0.5 mt-1">
                  {dotCount > 0 &&
                    Array.from({ length: dotCount }, (_, idx) => (
                      <span
                        key={idx}
                        className="w-1.5 h-1.5 rounded-full"
                        style={{
                          backgroundColor: isSelected ? 'var(--accent-on)' : 'var(--accent)',
                        }}
                      />
                    ))}
                </span>
              </button>
            );
          })}
        </motion.div>
      </div>

      {!compact && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[15px] font-bold">{formatLongDateES(selectedDate)}</span>
            <span className="text-[13px] font-medium" style={{ color: 'var(--text-muted)' }}>
              {selectedDayAppts.length} {selectedDayAppts.length === 1 ? 'cita' : 'citas'}
            </span>
          </div>

          {selectedDayAppts.length > 0 ? (
            <div className="space-y-2.5">
              {selectedDayAppts.map((appt) => (
                <AppointmentCard
                  key={appt.id}
                  appointment={appt}
                  selected={selectedAppointmentId === appt.id}
                  onSelect={onSelectAppointment}
                />
              ))}
            </div>
          ) : (
            <div
              className="g-card g-card-soft rounded-[18px] p-5 text-center text-[15px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              No tienes citas para este día.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
