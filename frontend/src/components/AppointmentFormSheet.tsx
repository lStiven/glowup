import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Clock, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { DURATION_OPTIONS, QUICK_TIME_SLOTS, QUICK_WORK_CHIPS } from '../constants/services';
import { Appointment, AppointmentInput, Client, ServiceItem, ServiceItemInput } from '../types';
import {
  findConflictingAppointment,
  findNextAvailableTime,
  formatLongDateES,
  formatTime12h,
} from '../utils/dates';
import { EASE_FLUID, SPRING_SHEET } from '../utils/motion';
import {
  findCatalogService,
  formatCop,
  normalizeServiceName,
  parsePriceInput,
  suggestedPrice,
} from '../utils/pricing';
import { ModernDatePicker } from './ModernDatePicker';

interface AppointmentFormSheetProps {
  open: boolean;
  defaultDate: string;
  editingAppointment?: Appointment | null;
  prefillClient?: Client | null;
  prefillService?: string;
  clients: Client[];
  services: ServiceItem[];
  onSaveService: (input: ServiceItemInput, id?: string) => Promise<void>;
  existingAppointments: Appointment[];
  onClose: () => void;
  onSave: (input: AppointmentInput, existingId?: string) => Promise<void>;
}

function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const SAVED_FEEDBACK_MS = 450;

function parseServiceList(workText: string): string[] {
  return workText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function AppointmentFormSheet({
  open,
  defaultDate,
  editingAppointment,
  prefillClient,
  prefillService,
  clients,
  services,
  onSaveService,
  existingAppointments,
  onClose,
  onSave,
}: AppointmentFormSheetProps) {
  const [clientName, setClientName] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [clientPhone, setClientPhone] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('10:00');
  const [timeExpanded, setTimeExpanded] = useState<boolean>(false);
  const [customTimeOpen, setCustomTimeOpen] = useState(false);
  const [workText, setWorkText] = useState('');
  const [duration, setDuration] = useState('1 h');
  const [durationTouched, setDurationTouched] = useState(false);
  const [priceText, setPriceText] = useState('');
  const [priceTouched, setPriceTouched] = useState(false);
  const [savedServiceName, setSavedServiceName] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pendingConflict, setPendingConflict] = useState<Appointment | null>(null);

  const wasOpenRef = useRef(false);
  const prevEditIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      prevEditIdRef.current = null;
      return;
    }

    const nextEditId = editingAppointment?.id ?? null;
    if (wasOpenRef.current && prevEditIdRef.current === nextEditId) {
      return;
    }
    wasOpenRef.current = true;
    prevEditIdRef.current = nextEditId;

    setError(null);
    setSaving(false);
    setPendingConflict(null);
    setDurationTouched(false);
    setTimeExpanded(false);
    setSavedServiceName(null);
    setSaved(false);

    if (editingAppointment) {
      setClientName(editingAppointment.clientName);
      setSelectedClientId(editingAppointment.clientId ?? null);
      setClientPhone(editingAppointment.clientPhone);
      setDate(editingAppointment.date);
      setTime(editingAppointment.time);
      setCustomTimeOpen(!QUICK_TIME_SLOTS.some((s) => s.value === editingAppointment.time));
      setWorkText(editingAppointment.services.join(', '));
      setDuration(editingAppointment.duration || '1 h');
      setPriceText(
        typeof editingAppointment.price === 'number' && editingAppointment.price > 0
          ? String(editingAppointment.price)
          : ''
      );
      setPriceTouched(true);
      setNotes(editingAppointment.notes);
      setMoreOpen(
        Boolean(
          editingAppointment.clientPhone ||
            editingAppointment.notes ||
            editingAppointment.duration
        )
      );
    } else {
      const suggestedTime =
        findNextAvailableTime(existingAppointments, defaultDate, '09:00') ?? '10:00';
      setClientName(prefillClient?.name ?? '');
      setSelectedClientId(prefillClient?.id ?? null);
      setClientPhone(prefillClient?.phone ?? '');
      setDate(defaultDate);
      setTime(suggestedTime);
      setCustomTimeOpen(!QUICK_TIME_SLOTS.some((s) => s.value === suggestedTime));
      setWorkText(prefillService ?? '');
      setDuration('1 h');
      setPriceText('');
      setPriceTouched(false);
      setNotes('');
      setMoreOpen(Boolean(prefillClient?.phone));
    }
  }, [open, editingAppointment, prefillClient, prefillService, defaultDate, existingAppointments]);

  const clientSuggestions = useMemo(() => {
    const q = normalizeSearch(clientName);
    if (!q || selectedClientId) return [];
    return clients.filter((c) => normalizeSearch(c.name).includes(q)).slice(0, 3);
  }, [clientName, selectedClientId, clients]);

  const conflictingSlots = useMemo(() => {
    const set = new Set<string>();
    for (const slot of QUICK_TIME_SLOTS) {
      if (
        findConflictingAppointment(
          existingAppointments,
          date,
          slot.value,
          editingAppointment?.id
        ) !== null
      ) {
        set.add(slot.value);
      }
    }
    return set;
  }, [existingAppointments, date, editingAppointment?.id]);

  const activeDayAppointmentsCount = useMemo(() => {
    return existingAppointments.filter(
      (a) =>
        a.status !== 'cancelled' &&
        a.date === date &&
        (!editingAppointment || a.id !== editingAppointment.id)
    ).length;
  }, [existingAppointments, date, editingAppointment]);

  const selectedServicesSet = useMemo(() => {
    return new Set(parseServiceList(workText).map(normalizeServiceName));
  }, [workText]);

  const serviceChips = useMemo(
    () =>
      services.length > 0
        ? services.map((s) => ({ name: s.name, price: s.price }))
        : QUICK_WORK_CHIPS.map((name) => ({ name, price: 0 })),
    [services]
  );

  const suggested = useMemo(
    () => suggestedPrice(parseServiceList(workText), services),
    [workText, services]
  );

  const unknownService = useMemo(
    () => parseServiceList(workText).find((name) => !findCatalogService(name, services)),
    [workText, services]
  );

  useEffect(() => {
    if (!open || priceTouched) return;
    setPriceText(suggested > 0 ? String(suggested) : '');
  }, [open, priceTouched, suggested]);

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    setError(null);
    if (!editingAppointment) {
      const hasConflict =
        findConflictingAppointment(existingAppointments, nextDate, time) !== null;
      if (hasConflict) {
        const nextAvailable = findNextAvailableTime(existingAppointments, nextDate, time);
        if (nextAvailable) {
          setTime(nextAvailable);
          setCustomTimeOpen(!QUICK_TIME_SLOTS.some((s) => s.value === nextAvailable));
        }
      }
      setTimeExpanded(true);
    }
  };

  const handleSelectTime = (nextTime: string) => {
    setTime(nextTime);
    setError(null);
    setTimeExpanded(false);
  };

  const handleToggleChip = (chip: string) => {
    const current = parseServiceList(workText);
    const chipKey = normalizeServiceName(chip);
    const exists = current.some((s) => normalizeServiceName(s) === chipKey);
    const updated = exists
      ? current.filter((s) => normalizeServiceName(s) !== chipKey)
      : [...current, chip];
    setWorkText(updated.join(', '));
  };

  const handleSaveUnknownService = async () => {
    if (!unknownService) return;
    const selected = parseServiceList(workText);
    const price = selected.length === 1 ? (parsePriceInput(priceText) ?? 0) : 0;
    setError(null);
    try {
      await onSaveService({ name: unknownService, price });
      setSavedServiceName(unknownService);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el servicio.');
    }
  };

  const buildPayload = (allowOverlap: boolean): AppointmentInput => {
    const services = parseServiceList(workText);
    const parsedPrice = parsePriceInput(priceText);
    const includeDuration =
      durationTouched || Boolean(editingAppointment?.duration) || moreOpen;

    return {
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim(),
      date,
      time,
      services,
      duration: includeDuration ? duration : undefined,
      price: parsedPrice && parsedPrice > 0 ? parsedPrice : undefined,
      notes: notes.trim(),
      allowOverlap,
    };
  };

  const executeSave = async (allowOverlap: boolean) => {
    setSaving(true);
    setError(null);
    try {
      await onSave(buildPayload(allowOverlap), editingAppointment?.id);
      setPendingConflict(null);
      setSaved(true);
      await new Promise((resolve) => window.setTimeout(resolve, SAVED_FEEDBACK_MS));
      onClose();
    } catch (err) {
      setPendingConflict(null);
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cita.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!clientName.trim()) {
      setError('Escribe el nombre del cliente para guardar.');
      return;
    }
    if (!date) {
      setError('Selecciona una fecha válida.');
      return;
    }
    if (!time) {
      setError('Elige una hora para la cita.');
      return;
    }
    if (priceText.trim() && parsePriceInput(priceText) === undefined) {
      setError('Revisa el precio: usa solo números y un valor razonable.');
      return;
    }

    const conflict = findConflictingAppointment(
      existingAppointments,
      date,
      time,
      editingAppointment?.id
    );
    if (conflict) {
      setPendingConflict(conflict);
      return;
    }

    void executeSave(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center p-0 lg:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={editingAppointment ? 'Editar cita' : 'Nueva cita'}
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.985 }}
            transition={SPRING_SHEET}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full lg:max-w-[540px] rounded-t-[26px] lg:rounded-[24px] max-h-[94dvh] flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--elevated-shadow)',
            }}
          >
            {/* Header */}
            <div
              className="px-5 py-4 flex items-center justify-between border-b shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h2 className="font-display text-[22px] font-semibold">
                {editingAppointment ? 'Editar cita' : 'Nueva cita'}
              </h2>
              <button
                type="button"
                aria-label="Cerrar formulario"
                onClick={onClose}
                className="w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

        {/* Form body */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-5 overflow-y-auto space-y-6 flex-1">
            {error && (
              <div
                role="alert"
                className="rounded-[14px] p-3.5 text-[15px] font-medium flex items-center gap-2.5"
                style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
              >
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Cliente */}
            <div className="space-y-1.5">
              <label htmlFor="appt-client-name" className="text-[15px] font-semibold block">
                ¿Quién viene? <span style={{ color: 'var(--accent)' }}>*</span>
              </label>
              <input
                id="appt-client-name"
                type="text"
                autoComplete="off"
                value={clientName}
                onChange={(e) => {
                  setClientName(e.target.value);
                  setSelectedClientId(null);
                  setError(null);
                }}
                placeholder="Ej. Carla Ramírez"
                className="g-input w-full rounded-[14px] px-4"
              />
              {clientSuggestions.length > 0 ? (
                <div className="space-y-1.5 pt-1">
                  {clientSuggestions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setClientName(c.name);
                        setSelectedClientId(c.id);
                        if (c.phone) setClientPhone(c.phone);
                      }}
                      className="w-full min-h-[48px] px-3.5 py-2 rounded-[12px] flex items-center justify-between gap-2 text-left cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      <span className="font-semibold text-[16px] truncate">{c.name}</span>
                      <span className="text-[13px] tabular-nums shrink-0 opacity-85">
                        {c.phone || 'Cliente guardado'}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                clientName.trim().length > 0 &&
                !selectedClientId && (
                  <p className="text-[13px] px-1" style={{ color: 'var(--text-muted)' }}>
                    Se guardará automáticamente en tu lista de clientes.
                  </p>
                )
              )}
            </div>

            {/* 2. Fecha (Primero se escoge la fecha con el calendario moderno) */}
            <div className="space-y-2">
              <label className="text-[15px] font-semibold block">
                ¿Qué día? <span style={{ color: 'var(--accent)' }}>*</span>
              </label>
              <ModernDatePicker
                value={date}
                appointments={existingAppointments}
                excludeAppointmentId={editingAppointment?.id}
                defaultExpanded={!editingAppointment}
                onChange={handleDateChange}
              />
            </div>

            {/* 3. Hora (Después se escoge la hora y se minimiza al elegir) */}
            <div className="space-y-3">
              <label className="text-[15px] font-semibold block">
                ¿A qué hora? <span style={{ color: 'var(--accent)' }}>*</span>
              </label>

              {/* Always-visible compact time summary toggle */}
              <button
                type="button"
                aria-expanded={timeExpanded}
                onClick={() => setTimeExpanded((prev) => !prev)}
                className="w-full min-h-[56px] px-3.5 py-2.5 rounded-[16px] border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: timeExpanded ? 'var(--accent)' : 'var(--border-subtle)',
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
                    <Clock className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-[16px] font-bold leading-tight tabular-nums truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatTime12h(time)}
                    </div>
                    <div
                      className="text-[13px] mt-0.5 truncate"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Para el {formatLongDateES(date)}
                      {activeDayAppointmentsCount > 0 &&
                        ` · ${activeDayAppointmentsCount} ${
                          activeDayAppointmentsCount === 1 ? 'cita' : 'citas'
                        }`}
                    </div>
                  </div>
                </div>

                <span
                  className="inline-flex items-center gap-1 text-[13px] font-bold shrink-0"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>{timeExpanded ? 'Ocultar' : 'Cambiar'}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      timeExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {/* Collapsible time selector card */}
              <AnimatePresence initial={false}>
                {timeExpanded && (
                  <motion.div
                    key="time-panel"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <div
                      className="rounded-[20px] p-3.5 border space-y-3"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        boxShadow: 'var(--card-shadow)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[14px] font-semibold"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {customTimeOpen ? 'Hora exacta' : 'Elige una hora'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCustomTimeOpen((prev) => !prev)}
                          className="min-h-[48px] px-3 rounded-[12px] text-[14px] font-bold cursor-pointer shrink-0 transition-colors"
                          style={{
                            color: 'var(--accent)',
                            backgroundColor: 'var(--accent-soft)',
                          }}
                        >
                          {customTimeOpen ? 'Franjas rápidas' : 'Otra hora'}
                        </button>
                      </div>

                      {customTimeOpen ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            aria-label="Hora exacta"
                            value={time}
                            onChange={(e) => {
                              setTime(e.target.value);
                              setError(null);
                            }}
                            className="g-input flex-1 rounded-[14px] px-4 tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => setTimeExpanded(false)}
                            className="g-btn-primary px-4 rounded-[14px] text-[15px] cursor-pointer shrink-0"
                          >
                            Listo
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-3 gap-2">
                            {QUICK_TIME_SLOTS.map((slot) => {
                              const isSelected = time === slot.value;
                              const isOccupied = conflictingSlots.has(slot.value);
                              return (
                                <button
                                  key={slot.value}
                                  type="button"
                                  onClick={() => handleSelectTime(slot.value)}
                                  className="min-h-[48px] rounded-[12px] px-2 text-[14px] font-semibold cursor-pointer tabular-nums flex items-center justify-center gap-1.5 transition-all duration-200 active:scale-[0.97]"
                                  style={{
                                    backgroundColor: isSelected
                                      ? 'var(--accent)'
                                      : 'var(--bg-subtle)',
                                    color: isSelected
                                      ? 'var(--accent-on)'
                                      : isOccupied
                                        ? 'var(--text-muted)'
                                        : 'var(--text-primary)',
                                  }}
                                >
                                  <span>{slot.label}</span>
                                  {isOccupied && (
                                    <span
                                      aria-label="Horario ocupado o cercano"
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{
                                        backgroundColor: isSelected
                                          ? 'var(--accent-on)'
                                          : 'var(--warning-text)',
                                      }}
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {conflictingSlots.size > 0 && (
                            <div
                              className="flex items-center gap-1.5 text-[12px] px-1"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <span
                                className="w-2 h-2 rounded-full inline-block shrink-0"
                                style={{ backgroundColor: 'var(--warning-text)' }}
                              />
                              <span>Con cita o a menos de 1 h de otra cita</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 4. Tipo de trabajo (opcional) */}
            <div className="space-y-2">
              <label htmlFor="appt-work" className="text-[15px] font-semibold block">
                Tipo de trabajo{' '}
                <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                  (opcional)
                </span>
              </label>
              <input
                id="appt-work"
                type="text"
                value={workText}
                onChange={(e) => setWorkText(e.target.value)}
                placeholder="Ej. Corte y cepillado, manicura..."
                className="g-input w-full rounded-[14px] px-4"
              />
              <div className="flex flex-wrap gap-2">
                {serviceChips.map((chip) => {
                  const active = selectedServicesSet.has(normalizeServiceName(chip.name));
                  return (
                    <button
                      key={chip.name}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleChip(chip.name)}
                      className="min-h-[48px] px-4 rounded-full text-[14px] font-semibold cursor-pointer transition-all duration-200 active:scale-[0.97]"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        border: active
                          ? '1.5px solid var(--accent)'
                          : '1.5px solid transparent',
                      }}
                    >
                      {chip.name}
                      {chip.price > 0 && (
                        <span className="font-normal tabular-nums">
                          {' · '}
                          {formatCop(chip.price)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {unknownService && (
                <button
                  type="button"
                  onClick={() => void handleSaveUnknownService()}
                  className="min-h-[48px] px-1 text-[14px] font-semibold cursor-pointer text-left"
                  style={{ color: 'var(--accent)' }}
                >
                  Guardar «{unknownService}» en mis servicios
                </button>
              )}
              {!unknownService && savedServiceName && (
                <p
                  role="status"
                  className="text-[14px] font-semibold px-1"
                  style={{ color: 'var(--success-text)' }}
                >
                  ✓ «{savedServiceName}» guardado en tus servicios
                </p>
              )}

              <div>
                <label htmlFor="appt-price" className="text-[15px] font-semibold block mb-1">
                  Precio{' '}
                  <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                    (opcional)
                  </span>
                </label>
                <input
                  id="appt-price"
                  type="text"
                  inputMode="numeric"
                  value={priceText}
                  onChange={(e) => {
                    setPriceText(e.target.value.replace(/\D/g, ''));
                    setPriceTouched(true);
                  }}
                  placeholder="Ej. 35000"
                  className="g-input w-full rounded-[14px] px-4 tabular-nums"
                />
                {parsePriceInput(priceText) !== undefined && (
                  <p
                    className="text-[13px] font-semibold tabular-nums mt-1"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {formatCop(parsePriceInput(priceText) ?? 0)}
                  </p>
                )}
                {suggested > 0 && parsePriceInput(priceText) !== suggested && (
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                      Tu tarifa:{' '}
                      <span className="font-bold tabular-nums">{formatCop(suggested)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPriceText(String(suggested));
                        setPriceTouched(false);
                      }}
                      className="min-h-[48px] px-4 rounded-full text-[14px] font-semibold cursor-pointer shrink-0 active:scale-[0.97]"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      Usar tarifa
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 5. Acordeón Más información */}
            <div
              className="rounded-[16px] overflow-hidden border"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((prev) => !prev)}
                className="w-full min-h-[50px] px-4 flex items-center justify-between font-semibold text-[15px] cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <span>Teléfono, duración y notas</span>
                <ChevronDown
                  className={`w-5 h-5 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <AnimatePresence initial={false}>
                {moreOpen && (
                  <motion.div
                    key="more-info-panel"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: EASE_FLUID }}
                    className="overflow-hidden"
                  >
                    <div
                      className="p-4 space-y-3.5"
                      style={{ backgroundColor: 'var(--bg-surface)' }}
                    >
                      <div>
                        <label htmlFor="appt-phone" className="text-[14px] font-semibold block mb-1">
                          Teléfono (para WhatsApp)
                        </label>
                        <input
                          id="appt-phone"
                          type="tel"
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="Ej. 300 456 7890"
                          className="g-input w-full rounded-[14px] px-4 tabular-nums"
                        />
                      </div>

                      <div>
                        <div className="max-w-[240px]">
                          <label
                            htmlFor="appt-duration"
                            className="text-[14px] font-semibold block mb-1"
                          >
                            Duración
                          </label>
                          <select
                            id="appt-duration"
                            value={duration}
                            onChange={(e) => {
                              setDuration(e.target.value);
                              setDurationTouched(true);
                            }}
                            className="g-input w-full rounded-[14px] px-3"
                          >
                            {DURATION_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>

                      </div>

                      <div>
                        <label htmlFor="appt-notes" className="text-[14px] font-semibold block mb-1">
                          Notas
                        </label>
                        <textarea
                          id="appt-notes"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Color de tinte, preferencia..."
                          className="g-input w-full rounded-[14px] p-3"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Sticky submit footer */}
          <div
            className="p-4 border-t shrink-0 safe-bottom"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <button
              type="submit"
              disabled={saving || saved}
              className="g-btn-primary w-full rounded-[14px] text-[17px] cursor-pointer disabled:opacity-60"
            >
              {saved
                ? '✓ Guardado'
                : saving
                  ? 'Guardando…'
                  : editingAppointment
                  ? 'Guardar cambios'
                  : 'Guardar cita'}
            </button>
          </div>
        </form>

        {/* < 60 min Proximity Warning Confirmation Dialog */}
        <AnimatePresence>
          {pendingConflict && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="absolute inset-0 z-10 flex items-center justify-center bg-black/55 backdrop-blur-xs p-5"
            >
              <motion.div
                role="alertdialog"
                aria-modal="true"
                aria-label="Cita muy cerca"
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.2, ease: EASE_FLUID }}
                className="w-full max-w-[390px] rounded-[22px] p-5 space-y-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  boxShadow: 'var(--elevated-shadow)',
                }}
              >
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--warning-bg)',
                    color: 'var(--warning-text)',
                  }}
                >
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-[19px] font-bold">Tienes una cita muy cerca</h3>
                  <p
                    className="text-[15px] leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Ya tienes una cita a las{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {formatTime12h(pendingConflict.time)}
                    </strong>{' '}
                    con{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {pendingConflict.clientName}
                    </strong>{' '}
                    (menos de 1 hora de separación). ¿Estás segura de que quieres agendar también a
                    las{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>{formatTime12h(time)}</strong>?
                  </p>
                </div>
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingConflict(null)}
                    className="g-btn-primary w-full rounded-[14px] text-[16px] cursor-pointer"
                  >
                    Cambiar hora
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void executeSave(true)}
                    className="g-btn-secondary w-full rounded-[14px] text-[15px] cursor-pointer"
                  >
                    {saving ? 'Guardando…' : 'Agendar de todas formas'}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
