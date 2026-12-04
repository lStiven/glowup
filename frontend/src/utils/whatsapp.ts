import { Appointment } from '../types';
import { formatLongDateES, formatTime12h } from './dates';

/** Normalizes a phone number into clean WhatsApp digits. */
export function formatWhatsAppDigits(rawPhone: string): string | null {
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7) return null;

  // If user explicitly entered international '+' prefix, preserve digits as-is
  if (trimmed.startsWith('+')) {
    return digits;
  }

  const defaultCountry = (import.meta.env.VITE_DEFAULT_COUNTRY_CODE || '57').replace(/\D/g, '');
  if (digits.length === 10 && defaultCountry) {
    return `${defaultCountry}${digits}`;
  }
  return digits;
}

/** Builds a friendly WhatsApp reminder link for an appointment. */
export function buildWhatsAppReminderUrl(appointment: Appointment): string | null {
  const digits = formatWhatsAppDigits(appointment.clientPhone);
  if (!digits) return null;

  const firstName = appointment.clientName.trim().split(/\s+/)[0] || appointment.clientName;
  const dateLabel = formatLongDateES(appointment.date).toLowerCase();
  const timeLabel = formatTime12h(appointment.time);
  const servicesLabel = appointment.services.filter(Boolean).join(', ');
  const servicePhrase = servicesLabel ? ` de ${servicesLabel}` : '';

  const message =
    `Hola ${firstName}, te recuerdo tu cita${servicePhrase} ` +
    `para el ${dateLabel} a las ${timeLabel}. ¡Te espero con mucho gusto!`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** Builds a general WhatsApp chat link for a client without a specific appointment. */
export function buildWhatsAppDirectUrl(phone: string, clientName?: string): string | null {
  const digits = formatWhatsAppDigits(phone);
  if (!digits) return null;
  const firstName = clientName?.trim().split(/\s+/)[0];
  const text = firstName ? `Hola ${firstName} 🌸 ` : '';
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

/** Builds a tel: URI for 1-tap calling on iPhone. */
export function buildTelUrl(phone: string): string | null {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned.length >= 7 ? `tel:${cleaned}` : null;
}
