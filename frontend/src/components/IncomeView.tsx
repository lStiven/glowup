import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Appointment } from '../types';
import { formatShortDateES, getTodayISO, getWeekDatesISO } from '../utils/dates';
import { EASE_FLUID, SPRING_PILL } from '../utils/motion';

interface IncomeViewProps {
  appointments: Appointment[];
  onSelectAppointment: (appointment: Appointment) => void;
}

type IncomePeriod = 'day' | 'week' | 'month';

export function IncomeView({ appointments, onSelectAppointment }: IncomeViewProps) {
  const [period, setPeriod] = useState<IncomePeriod>('day');
  const today = getTodayISO();
  const weekDates = useMemo(() => new Set(getWeekDatesISO(today)), [today]);
  const monthPrefix = today.slice(0, 7);

  const filtered = useMemo(() => {
    return appointments
      .filter((a) => {
        if (a.status === 'cancelled') return false;
        if (period === 'day') return a.date === today;
        if (period === 'week') return weekDates.has(a.date);
        return a.date.startsWith(monthPrefix);
      })
      .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  }, [appointments, period, today, weekDates, monthPrefix]);

  const { totalAmount, completedAmount, pendingAmount, completedCount } = useMemo(() => {
    let total = 0;
    let completed = 0;
    let pending = 0;
    let doneCount = 0;
    for (const appt of filtered) {
      const price = typeof appt.price === 'number' && appt.price > 0 ? appt.price : 0;
      total += price;
      if (appt.status === 'completed') {
        completed += price;
        doneCount += 1;
      } else {
        pending += price;
      }
    }
    return {
      totalAmount: total,
      completedAmount: completed,
      pendingAmount: pending,
      completedCount: doneCount,
    };
  }, [filtered]);

  return (
    <div className="space-y-4">
      {/* Period switcher */}
      <div
        role="tablist"
        aria-label="Periodo de ingresos"
        className="p-1 rounded-[14px] grid grid-cols-3 gap-1"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        {(
          [
            ['day', 'Hoy'],
            ['week', 'Semana'],
            ['month', 'Mes'],
          ] as [IncomePeriod, string][]
        ).map(([id, label]) => {
          const active = period === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPeriod(id)}
              className="relative z-10 min-h-[48px] rounded-[11px] text-[15px] font-semibold cursor-pointer transition-colors duration-200"
              style={{
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {active && (
                <motion.span
                  layoutId="income-period-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-[11px] -z-10"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    boxShadow: 'var(--card-shadow)',
                  }}
                />
              )}
              {label}
            </button>
          );
        })}
      </div>

      {/* Summary card */}
      <motion.div
        key={period}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: EASE_FLUID }}
        className="space-y-4"
      >
        <div className="g-card g-card-soft rounded-[22px] p-5 space-y-3">
          <div className="space-y-1">
            <div className="text-[14px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Total del periodo
            </div>
            <div
              className="text-[32px] font-bold tabular-nums leading-tight"
              style={{ color: 'var(--accent)' }}
            >
              ${totalAmount.toLocaleString('es-CO')}
            </div>
            <div className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              {filtered.length} {filtered.length === 1 ? 'cita' : 'citas'} · {completedCount}{' '}
              {completedCount === 1 ? 'realizada' : 'realizadas'}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold tabular-nums"
              style={{
                backgroundColor: 'var(--success-bg)',
                color: 'var(--success-text)',
              }}
            >
              <span>Cobrado: ${completedAmount.toLocaleString('es-CO')}</span>
            </span>
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold tabular-nums"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <span>Pendiente: ${pendingAmount.toLocaleString('es-CO')}</span>
            </span>
          </div>
        </div>

        {/* Breakdown list */}
        {filtered.length > 0 ? (
          <div className="space-y-2.5">
            {filtered.map((appt) => {
              const isCompleted = appt.status === 'completed';
              return (
                <button
                  key={appt.id}
                  type="button"
                  onClick={() => onSelectAppointment(appt)}
                  className="group g-card g-card-interactive w-full text-left rounded-[16px] p-3.5 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[16px] font-semibold truncate">{appt.clientName}</span>
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: isCompleted ? 'var(--success-bg)' : 'var(--bg-subtle)',
                          color: isCompleted ? 'var(--success-text)' : 'var(--text-secondary)',
                        }}
                      >
                        {isCompleted ? 'Realizada' : 'Pendiente'}
                      </span>
                    </div>
                    <div className="text-[14px] truncate" style={{ color: 'var(--text-secondary)' }}>
                      {appt.services.filter(Boolean).join(', ') || 'Cita general'} ·{' '}
                      {formatShortDateES(appt.date)}
                    </div>
                  </div>
                  <div className="text-[16px] font-bold tabular-nums shrink-0 transition-transform duration-200 group-hover:translate-x-[-2px]">
                    {typeof appt.price === 'number' && appt.price > 0 ? (
                      `$${appt.price.toLocaleString('es-CO')}`
                    ) : (
                      <span className="text-[13px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        Sin precio
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div
            className="g-card g-card-soft rounded-[20px] p-6 text-center text-[15px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Aún no hay citas registradas en este periodo.
          </div>
        )}
      </motion.div>
    </div>
  );
}
