import { motion } from 'framer-motion';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Appointment } from '../types';
import { addDaysISO, formatLongDateES, getRelativeDayLabel, getTodayISO } from '../utils/dates';
import { EASE_FLUID } from '../utils/motion';
import { AppointmentCard } from './AppointmentCard';

interface DayViewProps {
  selectedDate: string;
  appointments: Appointment[];
  selectedAppointmentId?: string | null;
  loading?: boolean;
  onChangeDate: (date: string) => void;
  onSelectAppointment: (appointment: Appointment) => void;
  onCreateAppointment: (date: string) => void;
}

export function DayView({
  selectedDate,
  appointments,
  selectedAppointmentId,
  loading = false,
  onChangeDate,
  onSelectAppointment,
  onCreateAppointment,
}: DayViewProps) {
  const today = getTodayISO();
  const isToday = selectedDate === today;
  const relativeLabel = getRelativeDayLabel(selectedDate);
  const longDate = formatLongDateES(selectedDate);

  const dayAppointments = appointments
    .filter((a) => a.date === selectedDate && a.status !== 'cancelled')
    .sort((a, b) => a.time.localeCompare(b.time));

  const pendingCount = dayAppointments.filter((a) => a.status === 'pending').length;

  return (
    <div className="space-y-4">
      {/* Date navigator */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Día anterior"
          onClick={() => onChangeDate(addDaysISO(selectedDate, -1))}
          className="g-btn-secondary w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="text-center flex-1 min-w-0">
          <div className="text-[19px] font-bold leading-tight truncate">{longDate}</div>
          <div className="mt-1 flex items-center justify-center gap-2 flex-wrap">
            {!isToday ? (
              <button
                type="button"
                onClick={() => onChangeDate(today)}
                className="min-h-[48px] px-4 rounded-full text-[13px] font-bold cursor-pointer transition-all duration-200 hover:shadow-sm active:scale-95"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                Volver a hoy
              </button>
            ) : (
              <span className="text-[14px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                {relativeLabel} · {dayAppointments.length}{' '}
                {dayAppointments.length === 1 ? 'cita' : 'citas'}
                {pendingCount > 0 && pendingCount < dayAppointments.length
                  ? ` (${pendingCount} ${pendingCount === 1 ? 'pendiente' : 'pendientes'})`
                  : ''}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          aria-label="Día siguiente"
          onClick={() => onChangeDate(addDaysISO(selectedDate, 1))}
          className="g-btn-secondary w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Appointments list or empty state */}
      <motion.div
        key={selectedDate}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: EASE_FLUID }}
      >
        {loading && dayAppointments.length === 0 ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="g-card rounded-[18px] p-4 h-[84px] animate-pulse"
                style={{ opacity: 0.6 }}
              />
            ))}
          </div>
        ) : dayAppointments.length > 0 ? (
          <div className="space-y-3">
            {dayAppointments.map((appt) => (
              <AppointmentCard
                key={appt.id}
                appointment={appt}
                selected={selectedAppointmentId === appt.id}
                onSelect={onSelectAppointment}
              />
            ))}
          </div>
        ) : (
          <div className="g-card g-card-soft rounded-[22px] p-7 text-center space-y-3 mt-2">
            <div
              className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <CalendarDays className="w-7 h-7" />
            </div>
            <h2 className="text-[19px] font-bold">No tienes citas para este día</h2>
            <p className="text-[15px] max-w-[300px] mx-auto" style={{ color: 'var(--text-secondary)' }}>
              Puedes descansar o anotar una nueva cita cuando te escriban.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onCreateAppointment(selectedDate)}
                className="g-btn-primary px-5 rounded-[14px] inline-flex items-center justify-center gap-2 text-[16px] cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                <span>Agendar primera cita</span>
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
