import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Edit3,
  MessageCircle,
  Phone,
  Repeat,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import { Appointment, AppointmentStatus } from '../types';
import { formatLongDateES, formatTime12h } from '../utils/dates';
import { EASE_FLUID, SPRING_SHEET } from '../utils/motion';
import { formatCop } from '../utils/pricing';
import { buildTelUrl, buildWhatsAppReminderUrl } from '../utils/whatsapp';

interface AppointmentDetailSheetProps {
  appointment: Appointment | null;
  inline?: boolean;
  onClose: () => void;
  onEdit: (appointment: Appointment) => void;
  onRebook: (appointment: Appointment) => void;
  onStatusChange: (id: string, status: AppointmentStatus) => Promise<void>;
  onCancelAppointment: (appointment: Appointment) => Promise<void>;
}

function formatPrice(price?: number): string | null {
  if (typeof price !== 'number' || price <= 0) return null;
  return formatCop(price);
}

export function AppointmentDetailSheet({
  appointment,
  inline = false,
  onClose,
  onEdit,
  onRebook,
  onStatusChange,
  onCancelAppointment,
}: AppointmentDetailSheetProps) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setConfirmCancel(false);
    setBusy(false);
  }, [appointment?.id]);

  const renderBody = (appt: Appointment) => {
    const isCompleted = appt.status === 'completed';
    const whatsappUrl = buildWhatsAppReminderUrl(appt);
    const telUrl = buildTelUrl(appt.clientPhone);
    const serviceNames = appt.services.map((s) => s.trim()).filter(Boolean);
    const priceLabel = formatPrice(appt.price);

    const handleToggleComplete = async () => {
      setBusy(true);
      try {
        await onStatusChange(appt.id, isCompleted ? 'pending' : 'completed');
      } finally {
        setBusy(false);
      }
    };

    const handleConfirmCancel = async () => {
      setBusy(true);
      try {
        await onCancelAppointment(appt);
        setConfirmCancel(false);
        onClose();
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold px-2.5 py-1 rounded-full mb-2"
              style={{
                backgroundColor: isCompleted ? 'var(--success-bg)' : 'var(--accent-soft)',
                color: isCompleted ? 'var(--success-text)' : 'var(--accent)',
              }}
            >
              {isCompleted ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Realizada</span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4" />
                  <span>Pendiente</span>
                </>
              )}
            </span>
            <h2 className="font-display text-[24px] font-semibold leading-tight break-words">
              {appt.clientName}
            </h2>
          </div>

          <button
            type="button"
            aria-label="Cerrar detalle"
            onClick={onClose}
            className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Services to perform */}
        <section
          aria-label="Servicios de la cita"
          className="rounded-[16px] p-4 space-y-3"
          style={{ backgroundColor: 'var(--accent-soft)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3
              className="flex items-center gap-2 text-[15px] font-semibold"
              style={{ color: 'var(--accent)' }}
            >
              <Scissors className="w-4 h-4" />
              <span>{serviceNames.length === 1 ? 'Servicio' : 'Servicios'}</span>
            </h3>
            {priceLabel && (
              <span className="text-[16px] font-bold tabular-nums">{priceLabel}</span>
            )}
          </div>
          {serviceNames.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {serviceNames.map((name, index) => (
                <li
                  key={`${name}-${index}`}
                  className="px-3 py-1.5 rounded-full text-[15px] font-semibold"
                  style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                >
                  {name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              Sin servicios anotados. Toca «Editar / Mover» para agregarlos.
            </p>
          )}
        </section>

        {/* Info card */}
        <div
          className="rounded-[16px] p-4 space-y-2.5"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[16px]">
            <span style={{ color: 'var(--text-secondary)' }}>Fecha</span>
            <span className="font-semibold text-right">{formatLongDateES(appt.date)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[16px]">
            <span style={{ color: 'var(--text-secondary)' }}>Hora</span>
            <span className="font-semibold tabular-nums">{formatTime12h(appt.time)}</span>
          </div>
          {appt.duration && (
            <div className="flex items-center justify-between gap-2 text-[15px]">
              <span style={{ color: 'var(--text-secondary)' }}>Duración</span>
              <span className="font-medium">{appt.duration}</span>
            </div>
          )}
          {appt.clientPhone && (
            <div className="flex items-center justify-between gap-2 text-[15px]">
              <span style={{ color: 'var(--text-secondary)' }}>Teléfono</span>
              {telUrl ? (
                <a
                  href={telUrl}
                  className="font-medium tabular-nums inline-flex items-center gap-1.5 underline"
                  style={{ color: 'var(--accent)' }}
                >
                  <Phone className="w-4 h-4" />
                  <span>{appt.clientPhone}</span>
                </a>
              ) : (
                <span className="font-medium tabular-nums">{appt.clientPhone}</span>
              )}
            </div>
          )}
          {appt.notes && (
            <div
              className="pt-2.5 border-t text-[15px] leading-relaxed"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>Notas:</strong> {appt.notes}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleComplete()}
            className="g-btn-primary w-full rounded-[14px] flex items-center justify-center gap-2 text-[16px] cursor-pointer disabled:opacity-60"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{isCompleted ? 'Marcar como pendiente' : 'Marcar como realizada'}</span>
          </button>

          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[50px] rounded-[14px] flex items-center justify-center gap-2 font-bold text-[16px] cursor-pointer transition-all duration-200 hover:brightness-95 hover:shadow-sm active:scale-[0.99]"
              style={{ backgroundColor: 'var(--wa-bg)', color: 'var(--wa-text)' }}
            >
              <MessageCircle className="w-5 h-5" />
              <span>Escribir por WhatsApp</span>
            </a>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => onEdit(appt)}
              className="g-btn-secondary rounded-[14px] flex items-center justify-center gap-2 text-[15px] cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Editar / Mover</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => onRebook(appt)}
              className="g-btn-secondary rounded-[14px] flex items-center justify-center gap-2 text-[15px] cursor-pointer"
            >
              <Repeat className="w-4 h-4" />
              <span>Volver a agendar</span>
            </button>
          </div>

          {/* Destructive action with 2-step confirmation */}
          <div className="pt-3 mt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            {!confirmCancel ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmCancel(true)}
                className="w-full min-h-[48px] rounded-[14px] flex items-center justify-center gap-2 font-semibold text-[15px] cursor-pointer transition-all duration-200 hover:brightness-95 active:scale-[0.99]"
                style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
              >
                <Trash2 className="w-4 h-4" />
                <span>Cancelar cita</span>
              </button>
            ) : (
              <div
                className="rounded-[16px] p-4 space-y-3"
                style={{ backgroundColor: 'var(--danger-bg)' }}
              >
                <p className="text-[15px] leading-snug" style={{ color: 'var(--text-primary)' }}>
                  ¿Cancelar la cita de <strong>{appt.clientName}</strong> (
                  {formatTime12h(appt.time)})?{' '}
                  <strong>Su ficha de cliente seguirá guardada.</strong>
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmCancel(false)}
                    className="g-btn-secondary rounded-[12px] text-[15px] cursor-pointer"
                  >
                    Mantener
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirmCancel()}
                    className="min-h-[48px] rounded-[12px] font-bold text-[15px] cursor-pointer transition-all duration-200 hover:brightness-95 active:scale-[0.99] disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--danger-solid)',
                      color: 'var(--danger-on)',
                    }}
                  >
                    Sí, cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (inline) {
    if (!appointment) return null;
    return (
      <motion.div
        key={appointment.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_FLUID }}
        className="g-card g-card-soft rounded-[22px] p-5"
      >
        {renderBody(appointment)}
      </motion.div>
    );
  }

  return (
    <AnimatePresence>
      {appointment && (
        <div className="fixed inset-0 z-40 flex items-end justify-center lg:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/45 backdrop-blur-xs"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Detalle de cita de ${appointment.clientName}`}
            initial={{ y: '100%', opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.7 }}
            transition={SPRING_SHEET}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[560px] rounded-t-[26px] p-5 pb-7 safe-bottom max-h-[90dvh] overflow-y-auto"
            style={{
              backgroundColor: 'var(--bg-surface)',
              boxShadow: 'var(--elevated-shadow)',
            }}
          >
            {renderBody(appointment)}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
