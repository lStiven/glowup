import { Check, MessageCircle } from 'lucide-react';
import { Appointment } from '../types';
import { revealRef, useHighlightedId } from '../context/HighlightContext';
import { splitTime12h } from '../utils/dates';
import { formatCop } from '../utils/pricing';
import { buildWhatsAppReminderUrl } from '../utils/whatsapp';

interface AppointmentCardProps {
  appointment: Appointment;
  selected?: boolean;
  onSelect: (appointment: Appointment) => void;
}

function formatPrice(price?: number): string | null {
  if (typeof price !== 'number' || price <= 0) return null;
  return formatCop(price);
}

export function AppointmentCard({ appointment, selected = false, onSelect }: AppointmentCardProps) {
  const flash = useHighlightedId() === appointment.id;
  const { main, period } = splitTime12h(appointment.time);
  const isCompleted = appointment.status === 'completed';
  const whatsappUrl = buildWhatsAppReminderUrl(appointment);
  const serviceSummary = appointment.services.filter(Boolean).join(', ');
  const priceLabel = formatPrice(appointment.price);

  return (
    <div
      ref={flash ? revealRef : undefined}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(appointment)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(appointment);
        }
      }}
      className={`group g-card g-card-interactive rounded-[18px] p-3.5 flex items-center gap-3.5 cursor-pointer ${
        selected ? 'g-card-selected' : ''
      } ${flash ? 'g-flash' : ''}`}
    >
      {/* Left time block */}
      <div
        className="w-[76px] shrink-0 rounded-[14px] py-2.5 px-2 text-center transition-transform duration-200 ease-out group-hover:scale-[1.03]"
        style={{
          backgroundColor: isCompleted ? 'var(--success-bg)' : 'var(--accent-soft)',
          color: isCompleted ? 'var(--success-text)' : 'var(--accent)',
        }}
      >
        <div className="text-[17px] font-bold leading-tight tabular-nums">{main}</div>
        <div className="text-[12px] font-semibold mt-0.5 flex items-center justify-center gap-0.5">
          {isCompleted && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
          <span>{period}</span>
        </div>
      </div>

      {/* Center client & work */}
      <div className="min-w-0 flex-1">
        <div
          className={`text-[18px] font-semibold leading-snug truncate ${
            isCompleted ? 'line-through opacity-75' : ''
          }`}
          style={{ color: 'var(--text-primary)' }}
        >
          {appointment.clientName}
        </div>
        {serviceSummary && (
          <div
            className="text-[15px] mt-0.5 truncate"
            style={{ color: 'var(--text-secondary)' }}
          >
            {serviceSummary}
          </div>
        )}
        {(isCompleted || priceLabel) && (
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {isCompleted && (
              <span
                className="text-[12px] font-semibold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--success-bg)',
                  color: 'var(--success-text)',
                }}
              >
                Realizada
              </span>
            )}
            {priceLabel && (
              <span
                className="text-[13px] font-medium tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                {priceLabel}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Contextual WhatsApp button (only if phone exists) */}
      {whatsappUrl && (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Escribir por WhatsApp a ${appointment.clientName}`}
          onClick={(e) => e.stopPropagation()}
          className="w-12 h-12 shrink-0 rounded-full flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 hover:shadow-md active:scale-95"
          style={{
            backgroundColor: 'var(--wa-bg)',
            color: 'var(--wa-text)',
          }}
        >
          <MessageCircle className="w-5 h-5" />
        </a>
      )}
    </div>
  );
}
