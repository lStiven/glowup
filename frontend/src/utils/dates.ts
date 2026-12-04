const MONTHS_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const MONTHS_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

const WEEKDAYS_FULL_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

const WEEKDAYS_SHORT_MON_FIRST = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const WEEKDAYS_INITIAL_MON_FIRST = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export { WEEKDAYS_SHORT_MON_FIRST, WEEKDAYS_INITIAL_MON_FIRST };

/** Parses YYYY-MM-DD strictly in local time (never UTC). */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Formats a local Date into YYYY-MM-DD without UTC conversion. */
export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns today's YYYY-MM-DD string in the device's local timezone. */
export function getTodayISO(): string {
  return formatLocalDateISO(new Date());
}

/** Adds or subtracts days from a YYYY-MM-DD date string safely in local time. */
export function addDaysISO(dateStr: string, deltaDays: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalDateISO(dt);
}

/** Adds or subtracts months from a YYYY-MM-DD date string safely in local time. */
export function addMonthsISO(dateStr: string, deltaMonths: number): string {
  const dt = parseLocalDate(dateStr);
  const targetMonth = dt.getMonth() + deltaMonths;
  const result = new Date(dt.getFullYear(), targetMonth, 1);
  const maxDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(dt.getDate(), maxDay));
  return formatLocalDateISO(result);
}

/** Returns Monday-Sunday (7 dates) containing the given YYYY-MM-DD date. */
export function getWeekDatesISO(dateStr: string): string[] {
  const dt = parseLocalDate(dateStr);
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const offsetFromMonday = (jsDay + 6) % 7;
  const monday = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - offsetFromMonday);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return formatLocalDateISO(d);
  });
}

/** Returns all calendar cells (Monday-first, 5 or 6 weeks) for a month. */
export function getMonthGridDates(year: number, monthIndex0: number): {
  date: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}[] {
  const firstDay = new Date(year, monthIndex0, 1);
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const leadingOffset = (firstDay.getDay() + 6) % 7; // Mon=0..Sun=6
  const totalCells = Math.ceil((leadingOffset + daysInMonth) / 7) * 7;

  return Array.from({ length: totalCells }, (_, idx) => {
    const cellDate = new Date(year, monthIndex0, 1 - leadingOffset + idx);
    return {
      date: formatLocalDateISO(cellDate),
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex0,
    };
  });
}

/** Formats HH:MM (24h) into clear Spanish 12-hour format (e.g. "2:30 p. m."). */
export function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

/** Splits 12h time into main digits and period for clean card alignment. */
export function splitTime12h(time24: string): { main: string; period: string } {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return { main: time24, period: '' };
  const period = h >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return {
    main: `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    period,
  };
}

/** Returns friendly relative label if today/tomorrow/yesterday, otherwise weekday name. */
export function getRelativeDayLabel(dateStr: string): string {
  const today = getTodayISO();
  if (dateStr === today) return 'Hoy';
  if (dateStr === addDaysISO(today, 1)) return 'Mañana';
  if (dateStr === addDaysISO(today, -1)) return 'Ayer';
  return WEEKDAYS_FULL_ES[parseLocalDate(dateStr).getDay()];
}

/** Formats date header like "Viernes, 4 de diciembre". */
export function formatLongDateES(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  const weekday = WEEKDAYS_FULL_ES[dt.getDay()];
  const day = dt.getDate();
  const month = MONTHS_ES[dt.getMonth()];
  return `${weekday}, ${day} de ${month}`;
}

/** Formats short date like "4 dic". */
export function formatShortDateES(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${dt.getDate()} ${MONTHS_SHORT_ES[dt.getMonth()]}`;
}

/** Formats weekday short + number like "Vie 4". */
export function getShortWeekdayAndDay(dateStr: string): { weekdayShort: string; dayNumber: number } {
  const dt = parseLocalDate(dateStr);
  const monFirstIdx = (dt.getDay() + 6) % 7;
  return {
    weekdayShort: WEEKDAYS_SHORT_MON_FIRST[monFirstIdx],
    dayNumber: dt.getDate(),
  };
}

/** Formats week range like "30 nov – 6 dic" or "1 – 7 dic". */
export function formatWeekRangeES(weekDates: string[]): string {
  if (weekDates.length === 0) return '';
  const start = parseLocalDate(weekDates[0]);
  const end = parseLocalDate(weekDates[weekDates.length - 1]);
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()} – ${end.getDate()} de ${MONTHS_ES[end.getMonth()]}`;
  }
  return `${start.getDate()} ${MONTHS_SHORT_ES[start.getMonth()]} – ${end.getDate()} ${MONTHS_SHORT_ES[end.getMonth()]}`;
}

/** Formats month title like "Diciembre 2026". */
export function formatMonthTitleES(year: number, monthIndex0: number): string {
  const name = MONTHS_ES[monthIndex0];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

export const MIN_APPOINTMENT_GAP_MINUTES = 60;

/** Converts an HH:MM (24h) string into minutes since midnight. */
export function timeToMinutes(time24: string): number | null {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

/** Converts minutes since midnight back into HH:MM (24h). */
export function minutesToTime24(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface ScheduleSlotLike {
  id: string;
  clientName: string;
  date: string;
  time: string;
  status: string;
}

/**
 * Finds the first active (non-cancelled) appointment on the same date
 * that is closer than MIN_APPOINTMENT_GAP_MINUTES (60 min) to the target time.
 */
export function findConflictingAppointment<T extends ScheduleSlotLike>(
  appointments: T[],
  date: string,
  time: string,
  excludeId?: string
): T | null {
  const targetMins = timeToMinutes(time);
  if (targetMins === null) return null;

  for (const appt of appointments) {
    if (appt.status === 'cancelled') continue;
    if (excludeId && appt.id === excludeId) continue;
    if (appt.date !== date) continue;
    const existingMins = timeToMinutes(appt.time);
    if (existingMins === null) continue;
    if (Math.abs(existingMins - targetMins) < MIN_APPOINTMENT_GAP_MINUTES) {
      return appt;
    }
  }
  return null;
}

/** Formats a warm Spanish conflict message for overlapping appointments. */
export function formatConflictMessage(conflict: ScheduleSlotLike): string {
  return `Ese horario se cruza con la cita de ${conflict.clientName} a las ${formatTime12h(conflict.time)}. Debe haber al menos 1 hora entre citas.`;
}

/**
 * Suggests the nearest available time on the same day (stepping in 30-minute increments
 * between 08:00 and 20:30) that respects the 60-minute gap rule.
 */
export function findNextAvailableTime(
  appointments: ScheduleSlotLike[],
  date: string,
  preferredTime: string,
  excludeId?: string
): string | null {
  const startMins = timeToMinutes(preferredTime) ?? 10 * 60;
  const roundedStart = Math.ceil(startMins / 30) * 30;
  const minWork = 8 * 60;
  const maxWork = 20 * 60 + 30;

  // Search forward from preferred time
  for (let mins = Math.max(minWork, roundedStart); mins <= maxWork; mins += 30) {
    const candidate = minutesToTime24(mins);
    if (!findConflictingAppointment(appointments, date, candidate, excludeId)) {
      return candidate;
    }
  }

  // Fallback: search earlier in the day
  for (let mins = Math.min(maxWork, roundedStart - 30); mins >= minWork; mins -= 30) {
    const candidate = minutesToTime24(mins);
    if (!findConflictingAppointment(appointments, date, candidate, excludeId)) {
      return candidate;
    }
  }

  return null;
}
