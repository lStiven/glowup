import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Appointment } from '../types';
import {
  addDaysISO,
  formatLongDateES,
  formatMonthTitleES,
  formatShortDateES,
  getMonthGridDates,
  getRelativeDayLabel,
  getTodayISO,
  parseLocalDate,
  WEEKDAYS_SHORT_MON_FIRST,
} from '../utils/dates';

interface ModernDatePickerProps {
  value: string;
  appointments?: Appointment[];
  excludeAppointmentId?: string;
  defaultExpanded?: boolean;
  onChange: (dateISO: string) => void;
}

function getDotCount(appointmentCount: number): number {
  if (appointmentCount <= 0) return 0;
  if (appointmentCount <= 2) return 1;
  if (appointmentCount <= 4) return 2;
  return 3;
}

export function ModernDatePicker({
  value,
  appointments = [],
  excludeAppointmentId,
  defaultExpanded = true,
  onChange,
}: ModernDatePickerProps) {
  const today = getTodayISO();
  const todayParsed = parseLocalDate(today);
  const todayYear = todayParsed.getFullYear();
  const todayMonthIndex = todayParsed.getMonth();

  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
  const [viewingMonth, setViewingMonth] = useState<{ year: number; monthIndex: number }>(() => {
    const dt = parseLocalDate(value || today);
    return { year: dt.getFullYear(), monthIndex: dt.getMonth() };
  });
  const [navDirection, setNavDirection] = useState<number>(1);

  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded]);

  useEffect(() => {
    if (!value) return;
    const dt = parseLocalDate(value);
    const nextYear = dt.getFullYear();
    const nextMonth = dt.getMonth();
    setViewingMonth((prev) => {
      if (prev.year === nextYear && prev.monthIndex === nextMonth) return prev;
      const prevSerial = prev.year * 12 + prev.monthIndex;
      const nextSerial = nextYear * 12 + nextMonth;
      setNavDirection(nextSerial >= prevSerial ? 1 : -1);
      return { year: nextYear, monthIndex: nextMonth };
    });
  }, [value]);

  const countByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const appt of appointments) {
      if (appt.status === 'cancelled') continue;
      if (excludeAppointmentId && appt.id === excludeAppointmentId) continue;
      map.set(appt.date, (map.get(appt.date) ?? 0) + 1);
    }
    return map;
  }, [appointments, excludeAppointmentId]);

  const cells = useMemo(
    () => getMonthGridDates(viewingMonth.year, viewingMonth.monthIndex),
    [viewingMonth.year, viewingMonth.monthIndex]
  );

  const quickPicks = useMemo(
    () => [
      { label: 'Hoy', date: today },
      { label: 'Mañana', date: addDaysISO(today, 1) },
      { label: 'En 1 semana', date: addDaysISO(today, 7) },
    ],
    [today]
  );

  const isViewingCurrentMonth =
    viewingMonth.year === todayYear && viewingMonth.monthIndex === todayMonthIndex;

  const selectedCount = countByDate.get(value) ?? 0;
  const relativeLabel = getRelativeDayLabel(value);
  const isTodayOrTomorrow = value === today || value === addDaysISO(today, 1);

  const handleSelectDate = (nextDate: string) => {
    onChange(nextDate);
    setExpanded(false);
  };

  const shiftMonth = (delta: number) => {
    setNavDirection(delta >= 0 ? 1 : -1);
    setViewingMonth((prev) => {
      const target = new Date(prev.year, prev.monthIndex + delta, 1);
      return { year: target.getFullYear(), monthIndex: target.getMonth() };
    });
  };

  const jumpToTodayMonth = () => {
    const prevSerial = viewingMonth.year * 12 + viewingMonth.monthIndex;
    const todaySerial = todayYear * 12 + todayMonthIndex;
    setNavDirection(todaySerial >= prevSerial ? 1 : -1);
    setViewingMonth({ year: todayYear, monthIndex: todayMonthIndex });
    handleSelectDate(today);
  };

  const occupancySummary =
    selectedCount > 0
      ? `${selectedCount} ${selectedCount === 1 ? 'cita' : 'citas'}`
      : 'Día libre';

  return (
    <div className="space-y-3">
      {/* Always-visible compact summary toggle */}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full min-h-[56px] px-3.5 py-2.5 rounded-[16px] border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: expanded ? 'var(--accent)' : 'var(--border-subtle)',
          boxShadow: 'var(--card-shadow)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div
              className="text-[16px] font-bold leading-tight truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatLongDateES(value)}
            </div>
            <div
              className="text-[13px] mt-0.5 truncate"
              style={{ color: 'var(--text-secondary)' }}
            >
              {isTodayOrTomorrow ? `${relativeLabel} · ${occupancySummary}` : occupancySummary}
            </div>
          </div>
        </div>

        <span
          className="inline-flex items-center gap-1 text-[13px] font-bold shrink-0"
          style={{ color: 'var(--accent)' }}
        >
          <span>{expanded ? 'Ocultar' : 'Cambiar'}</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {/* Collapsible quick picks + month calendar */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="calendar-panel"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="space-y-3 pt-0.5">
              {/* Quick-pick date pills */}
              <div className="grid grid-cols-3 gap-2">
                {quickPicks.map((pill) => {
                  const active = value === pill.date;
                  return (
                    <button
                      key={pill.label}
                      type="button"
                      onClick={() => handleSelectDate(pill.date)}
                      aria-pressed={active}
                      className="min-h-[48px] px-2.5 py-2 rounded-[14px] flex flex-col items-center justify-center cursor-pointer transition-all active:scale-[0.98]"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                        color: active ? 'var(--accent-on)' : 'var(--text-primary)',
                        boxShadow: active ? 'var(--card-shadow)' : 'none',
                      }}
                    >
                      <span className="text-[13px] font-bold leading-tight">{pill.label}</span>
                      <span
                        className="text-[11px] font-medium tabular-nums mt-0.5"
                        style={{ opacity: active ? 0.9 : 0.75 }}
                      >
                        {formatShortDateES(pill.date)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Elevated calendar card */}
              <div
                className="rounded-[20px] p-3.5 sm:p-4 border space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--card-shadow)',
                }}
              >
                {/* Month navigation header */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-label="Mes anterior"
                    onClick={() => shiftMonth(-1)}
                    className="g-btn-secondary w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div className="flex items-center justify-center gap-2 min-w-0 flex-1">
                    <span className="font-display text-[19px] font-semibold leading-tight text-center truncate">
                      {formatMonthTitleES(viewingMonth.year, viewingMonth.monthIndex)}
                    </span>
                    {!isViewingCurrentMonth && (
                      <button
                        type="button"
                        onClick={jumpToTodayMonth}
                        className="min-h-[48px] px-3 rounded-full text-[13px] font-bold cursor-pointer shrink-0 transition-opacity hover:opacity-90"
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
                    onClick={() => shiftMonth(1)}
                    className="g-btn-secondary w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Weekday headers */}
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

                {/* Animated month grid */}
                <motion.div
                  key={`${viewingMonth.year}-${viewingMonth.monthIndex}`}
                  initial={{ opacity: 0, x: navDirection * 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="grid grid-cols-7 gap-1"
                >
                  {cells.map((cell) => {
                    const isSelected = cell.date === value;
                    const isToday = cell.date === today;
                    const isPast = cell.date < today;
                    const count = countByDate.get(cell.date) ?? 0;
                    const dotCount = getDotCount(count);

                    const opacity =
                      isSelected || isToday ? 1 : !cell.inCurrentMonth ? 0.35 : isPast ? 0.58 : 1;

                    return (
                      <button
                        key={cell.date}
                        type="button"
                        onClick={() => handleSelectDate(cell.date)}
                        aria-label={`${formatLongDateES(cell.date)}, ${count} ${count === 1 ? 'cita' : 'citas'}`}
                        aria-pressed={isSelected}
                        className="min-h-[48px] rounded-[14px] flex flex-col items-center justify-center cursor-pointer tabular-nums transition-all active:scale-95"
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
                          border:
                            isToday && !isSelected
                              ? '1.5px solid var(--accent)'
                              : '1.5px solid transparent',
                          boxShadow: isSelected ? '0 6px 14px -4px rgba(0, 0, 0, 0.25)' : 'none',
                          opacity,
                        }}
                      >
                        <span
                          className={`text-[15px] leading-none ${isSelected || isToday ? 'font-bold' : 'font-semibold'}`}
                        >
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

                {/* Footer legend */}
                <div
                  className="pt-2 border-t flex items-center justify-between gap-3 text-[12px] flex-wrap"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full inline-block"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                    <span>Con citas agendadas</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-3.5 h-3.5 rounded-[5px] inline-block"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        border: '1.5px solid var(--accent)',
                      }}
                    />
                    <span>Hoy</span>
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
