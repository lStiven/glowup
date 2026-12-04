import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  MessageCircle,
  Phone,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { Appointment, AppointmentStatus } from '../types';
import { formatLongDateES, formatTime12h } from '../utils/dates';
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
  return `$${price.toLocaleString('es-CO')}`;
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

  if (!appointment) return null;

  const isCompleted = appointment.status === 'completed';
  const whatsappUrl = buildWhatsAppReminderUrl(appointment);
  const telUrl = buildTelUrl(appointment.clientPhone);
  const serviceSummary = appointment.services.filter(Boolean).join(', ');
  const priceLabel = formatPrice(appointment.price);

  const handleToggleComplete = async () => {
    setBusy(true);
    try {
      await onStatusChange(appointment.id, isCompleted ? 'pending' : 'completed');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    setBusy(true);
    try {
      await onCancelAppointment(appointment);
      setConfirmCancel(false);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const body = (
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
            {appointment.clientName}
          </h2>
          {serviceSummary && (
            <p className="text-[16px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {serviceSummary}
            </p>
          )}
        </div>

        <button
          type="button"
          aria-label="Cerrar detalle"
          onClick={onClose}
          className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Info card */}
      <div
        className="rounded-[16px] p-4 space-y-2.5"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2 text-[16px]">
          <span style={{ color: 'var(--text-secondary)' }}>Fecha</span>
          <span className="font-semibold text-right">{formatLongDateES(appointment.date)}</span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[16px]">
          <span style={{ color: 'var(--text-secondary)' }}>Hora</span>
          <span className="font-semibold tabular-nums">{formatTime12h(appointment.time)}</span>
        </div>
        {appointment.duration && (
          <div className="flex items-center justify-between gap-2 text-[15px]">
            <span style={{ color: 'var(--text-secondary)' }}>Duración</span>
            <span className="font-medium">{appointment.duration}</span>
          </div>
        )}
        {appointment.clientPhone && (
          <div className="flex items-center justify-between gap-2 text-[15px]">
            <span style={{ color: 'var(--text-secondary)' }}>Teléfono</span>
            {telUrl ? (
              <a
                href={telUrl}
                className="font-medium tabular-nums inline-flex items-center gap-1.5 underline"
                style={{ color: 'var(--accent)' }}
              >
                <Phone className="w-4 h-4" />
                <span>{appointment.clientPhone}</span>
              </a>
            ) : (
              <span className="font-medium tabular-nums">{appointment.clientPhone}</span>
            )}
          </div>
        )}
        {priceLabel && (
          <div className="flex items-center justify-between gap-2 text-[15px]">
            <span style={{ color: 'var(--text-secondary)' }}>Precio</span>
            <span className="font-bold tabular-nums">{priceLabel}</span>
          </div>
        )}
        {appointment.notes && (
          <div
            className="pt-2.5 border-t text-[15px] leading-relaxed"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <strong style={{ color: 'var(--text-primary)' }}>Notas:</strong> {appointment.notes}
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
            className="w-full min-h-[50px] rounded-[14px] flex items-center justify-center gap-2 font-bold text-[16px] cursor-pointer transition-opacity hover:opacity-90"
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
            onClick={() => onEdit(appointment)}
            className="g-btn-secondary rounded-[14px] flex items-center justify-center gap-2 text-[15px] cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>Editar / Mover</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onRebook(appointment)}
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
              className="w-full min-h-[48px] rounded-[14px] flex items-center justify-center gap-2 font-semibold text-[15px] cursor-pointer transition-opacity hover:opacity-90"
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
                ¿Cancelar la cita de <strong>{appointment.clientName}</strong> (
                {formatTime12h(appointment.time)})?{' '}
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
                  className="min-h-[48px] rounded-[12px] font-bold text-[15px] cursor-pointer disabled:opacity-60"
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

  if (inline) {
    return <div className="g-card rounded-[22px] p-5">{body}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 lg:hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detalle de cita de ${appointment.clientName}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] rounded-t-[26px] p-5 pb-7 safe-bottom max-h-[90dvh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg-surface)',
          boxShadow: 'var(--elevated-shadow)',
        }}
      >
        {body}
      </div>
    </div>
  );
}
