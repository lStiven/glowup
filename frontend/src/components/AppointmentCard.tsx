import { motion } from 'framer-motion';
import { CheckCircle2, ChevronRight, FileText, XCircle } from 'lucide-react';
import { getServiceStyle } from '../constants/services';
import { Appointment } from '../types';
import { splitTime12h } from '../utils/dates';

interface AppointmentCardProps {
  appointment: Appointment;
  onSelect: (appointment: Appointment) => void;
  index?: number;
}

export function AppointmentCard({ appointment, onSelect, index = 0 }: AppointmentCardProps) {
  const { main, period } = splitTime12h(appointment.time);
  const isCompleted = appointment.status === 'completed';
  const isCancelled = appointment.status === 'cancelled';

  return (
    <motion.button
      type="button"
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.24, delay: Math.min(index * 0.04, 0.2) }}
      whileTap={{ scale: 0.985 }}
      onClick={() => onSelect(appointment)}
      className={`w-full text-left bg-white rounded-[22px] border p-4 shadow-pearl transition-colors cursor-pointer flex items-stretch gap-3.5 ${
        isCancelled
          ? 'border-[#EFE5EC] opacity-65'
          : isCompleted
          ? 'border-[#D7EAE1] bg-[#FCFDFC]'
          : 'border-[#EAE1F5] active:bg-[#FAF6FE]'
      }`}
    >
      {/* Time column */}
      <div
        className={`w-[72px] shrink-0 rounded-2xl flex flex-col items-center justify-center py-2.5 px-1 border ${
          isCompleted
            ? 'bg-[#E7F5EE] border-[#CBE7DC] text-[#276951]'
            : isCancelled
            ? 'bg-[#FBEFF3] border-[#EED6DE] text-[#9B4760]'
            : 'bg-[#F2EBFA] border-[#DFD2F2] text-[#5B3272]'
        }`}
      >
        <span className="text-[18px] font-bold leading-tight tabular-nums">{main}</span>
        <span className="text-[11px] font-bold tracking-wide uppercase mt-0.5">{period}</span>
      </div>

      {/* Main details */}
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="flex items-center justify-between gap-2">
          <h3
            className={`text-[18px] font-bold truncate ${
              isCancelled ? 'line-through text-[#665574]' : 'text-[#24172D]'
            }`}
          >
            {appointment.clientName}
          </h3>
          {isCompleted ? (
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#276951] bg-[#E7F5EE] px-2.5 py-0.5 rounded-full shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Lista
            </span>
          ) : isCancelled ? (
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#9B4760] bg-[#FBEFF3] px-2.5 py-0.5 rounded-full shrink-0">
              <XCircle className="w-3.5 h-3.5" />
              Cancelada
            </span>
          ) : (
            <ChevronRight className="w-5 h-5 text-[#9E7EC8] shrink-0" />
          )}
        </div>

        {/* Service chips */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {appointment.services.map((srv) => {
            const style = getServiceStyle(srv);
            return (
              <span
                key={srv}
                className={`text-[13px] font-semibold px-2.5 py-0.5 rounded-full border ${style.bgClass} ${style.textClass} ${style.borderClass}`}
              >
                {srv}
              </span>
            );
          })}
        </div>

        {/* Notes preview */}
        {appointment.notes && (
          <p className="mt-2 text-[14px] text-[#665574] flex items-start gap-1.5 line-clamp-2">
            <FileText className="w-4 h-4 text-[#9E7EC8] shrink-0 mt-0.5" />
            <span className="truncate">{appointment.notes}</span>
          </p>
        )}
      </div>
    </motion.button>
  );
}
