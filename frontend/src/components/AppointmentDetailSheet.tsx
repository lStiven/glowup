import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  MessageCircle,
  Pencil,
  Phone,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getServiceStyle } from '../constants/services';
import { Appointment, AppointmentStatus } from '../types';
import { formatLongDateES, formatTime12h } from '../utils/dates';
import { buildTelUrl, buildWhatsAppReminderUrl } from '../utils/whatsapp';

interface AppointmentDetailSheetProps {
  appointment: Appointment | null;
  onClose: () => void;
  onEdit: (appointment: Appointment) => void;
  onStatusChange: (id: string, status: AppointmentStatus) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function AppointmentDetailSheet({
  appointment,
  onClose,
  onEdit,
  onStatusChange,
  onDelete,
}: AppointmentDetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const whatsappUrl = appointment ? buildWhatsAppReminderUrl(appointment) : null;
  const telUrl = appointment ? buildTelUrl(appointment.clientPhone) : null;
  const isCompleted = appointment?.status === 'completed';

  const handleToggleComplete = async () => {
    if (!appointment || busy) return;
    setBusy(true);
    try {
      await onStatusChange(appointment.id, isCompleted ? 'pending' : 'completed');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!appointment || busy) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      await onDelete(appointment.id);
      setConfirmDelete(false);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleClose = () => {
    setConfirmDelete(false);
    onClose();
  };

  return (
    <AnimatePresence>
      {appointment && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-[#24172D]/35 backdrop-blur-xs"
          />

          {/* Bottom sheet */}
          <motion.div
            initial={{ y: '100%', opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.6 }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            className="relative w-full max-w-md bg-[#FAF8FC] rounded-t-[30px] sm:rounded-[30px] border-t sm:border border-[#EAE1F5] p-5 pb-7 safe-bottom shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            {/* Drag handle */}
            <div className="w-10 h-1.5 bg-[#DFD2F2] rounded-full mx-auto mb-4 sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span
                  className={`inline-block text-[12px] font-bold px-3 py-1 rounded-full mb-2 ${
                    isCompleted
                      ? 'bg-[#E7F5EE] text-[#276951]'
                      : appointment.status === 'cancelled'
                      ? 'bg-[#FBEFF3] text-[#9B4760]'
                      : 'bg-[#F3ECFA] text-[#6A3E86]'
                  }`}
                >
                  {isCompleted
                    ? 'Cita completada'
                    : appointment.status === 'cancelled'
                    ? 'Cancelada'
                    : 'Cita pendiente'}
                </span>
                <h2 className="font-display text-2xl font-semibold text-[#24172D] leading-tight">
                  {appointment.clientName}
                </h2>
                {appointment.clientPhone && (
                  <p className="text-[15px] text-[#665574] mt-0.5 tabular-nums">
                    {appointment.clientPhone}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar"
                className="w-11 h-11 rounded-full bg-white border border-[#EAE1F5] text-[#665574] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Info card */}
            <div className="mt-4 bg-white rounded-[22px] border border-[#EAE1F5] p-4 space-y-3 shadow-pearl">
              <div className="flex items-center gap-3 text-[16px] text-[#24172D]">
                <div className="w-10 h-10 rounded-xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <span className="font-semibold capitalize">{formatLongDateES(appointment.date)}</span>
              </div>

              <div className="flex items-center gap-3 text-[16px] text-[#24172D]">
                <div className="w-10 h-10 rounded-xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <span className="font-semibold tabular-nums">{formatTime12h(appointment.time)}</span>
              </div>

              <div className="pt-1">
                <p className="text-[13px] font-bold uppercase tracking-wider text-[#665574] mb-2">
                  Trabajo a realizar
                </p>
                <div className="flex flex-wrap gap-2">
                  {appointment.services.map((srv) => {
                    const style = getServiceStyle(srv);
                    return (
                      <span
                        key={srv}
                        className={`text-[14px] font-semibold px-3 py-1 rounded-full border ${style.bgClass} ${style.textClass} ${style.borderClass}`}
                      >
                        {srv}
                      </span>
                    );
                  })}
                </div>
              </div>

              {appointment.notes && (
                <div className="pt-2 border-t border-[#F2EBFA] flex items-start gap-3">
                  <FileText className="w-5 h-5 text-[#9E7EC8] shrink-0 mt-0.5" />
                  <p className="text-[15px] text-[#24172D] leading-relaxed whitespace-pre-line">
                    {appointment.notes}
                  </p>
                </div>
              )}
            </div>

            {/* Quick contact actions */}
            {(whatsappUrl || telUrl) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[52px] rounded-2xl bg-[#E8F7EF] border border-[#BDE5CF] text-[#1E7E4E] font-bold text-[15px] flex items-center justify-center gap-2 px-4 active:scale-[0.98] transition-transform"
                  >
                    <MessageCircle className="w-5 h-5" />
                    Recordar por WhatsApp
                  </a>
                )}
                {telUrl && (
                  <a
                    href={telUrl}
                    className="min-h-[52px] rounded-2xl bg-[#F2EBFA] border border-[#DFD2F2] text-[#5B3272] font-bold text-[15px] flex items-center justify-center gap-2 px-4 active:scale-[0.98] transition-transform"
                  >
                    <Phone className="w-5 h-5" />
                    Llamar clienta
                  </a>
                )}
              </div>
            )}

            {/* Primary status & edit/delete */}
            <div className="space-y-2.5 mt-4">
              <button
                type="button"
                disabled={busy}
                onClick={handleToggleComplete}
                className={`w-full min-h-[52px] rounded-2xl font-bold text-[16px] flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98] ${
                  isCompleted
                    ? 'bg-white border border-[#DFD2F2] text-[#5B3272]'
                    : 'bg-[#5B3272] text-white shadow-plum-lg'
                }`}
              >
                {isCompleted ? (
                  <>
                    <RotateCcw className="w-5 h-5" />
                    Marcar como pendiente
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    Marcar como completada
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const current = appointment;
                    handleClose();
                    onEdit(current);
                  }}
                  className="min-h-[48px] rounded-2xl bg-white border border-[#EAE1F5] text-[#24172D] font-semibold text-[15px] flex items-center justify-center gap-2 cursor-pointer active:bg-[#F2EBFA]"
                >
                  <Pencil className="w-4 h-4 text-[#5B3272]" />
                  Editar
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDelete}
                  className={`min-h-[48px] rounded-2xl border font-semibold text-[15px] flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    confirmDelete
                      ? 'bg-[#9B4760] border-[#9B4760] text-white'
                      : 'bg-[#FBEFF3] border-[#EED6DE] text-[#9B4760]'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {confirmDelete ? 'Confirmar' : 'Eliminar'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
