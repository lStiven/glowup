import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, Clock, Plus, Sparkles, X } from 'lucide-react';
import { QUICK_TIME_SLOTS, SERVICE_PRESETS } from '../constants/services';
import { Appointment, AppointmentInput, Client } from '../types';
import {
  addDaysISO,
  findConflictingAppointment,
  findNextAvailableTime,
  formatConflictMessage,
  formatTime12h,
  getTodayISO,
} from '../utils/dates';

interface AppointmentFormSheetProps {
  open: boolean;
  initialAppointment: Appointment | null;
  defaultDate: string;
  prefillClient: Client | null;
  appointments: Appointment[];
  clients: Client[];
  onClose: () => void;
  onSave: (input: AppointmentInput, existingId?: string) => Promise<void>;
}

export function AppointmentFormSheet({
  open,
  initialAppointment,
  defaultDate,
  prefillClient,
  appointments,
  clients,
  onClose,
  onSave,
}: AppointmentFormSheetProps) {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('10:00');
  const [services, setServices] = useState<string[]>(['Corte']);
  const [customService, setCustomService] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialAppointment) {
      setClientName(initialAppointment.clientName);
      setClientPhone(initialAppointment.clientPhone);
      setDate(initialAppointment.date);
      setTime(initialAppointment.time);
      setServices(initialAppointment.services.length ? initialAppointment.services : ['Corte']);
      setNotes(initialAppointment.notes);
    } else if (prefillClient) {
      setClientName(prefillClient.name);
      setClientPhone(prefillClient.phone);
      setDate(defaultDate);
      setTime(findNextAvailableTime(appointments, defaultDate, '10:00') ?? '10:00');
      setServices(
        prefillClient.lastServices && prefillClient.lastServices.length > 0
          ? prefillClient.lastServices
          : ['Corte']
      );
      setNotes(prefillClient.notes || '');
    } else {
      setClientName('');
      setClientPhone('');
      setDate(defaultDate);
      setTime(findNextAvailableTime(appointments, defaultDate, '10:00') ?? '10:00');
      setServices(['Corte']);
      setNotes('');
    }
    setCustomService('');
  }, [open, initialAppointment, prefillClient, defaultDate, appointments]);

  const conflictingAppointment = useMemo(
    () => findConflictingAppointment(appointments, date, time, initialAppointment?.id),
    [appointments, date, time, initialAppointment?.id]
  );

  const suggestedTime = useMemo(
    () =>
      conflictingAppointment
        ? findNextAvailableTime(appointments, date, time, initialAppointment?.id)
        : null,
    [conflictingAppointment, appointments, date, time, initialAppointment?.id]
  );

  const matchingClients = useMemo(() => {
    const q = clientName.trim().toLowerCase();
    if (!q) return clients.slice(0, 5);
    return clients
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .slice(0, 5);
  }, [clientName, clients]);

  const toggleService = (name: string) => {
    setServices((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const addCustomService = () => {
    const trimmed = customService.trim();
    if (!trimmed) return;
    if (!services.includes(trimmed)) {
      setServices((prev) => [...prev, trimmed]);
    }
    setCustomService('');
  };

  const selectFrequentClient = (client: Client) => {
    setClientName(client.name);
    if (client.phone) setClientPhone(client.phone);
    if (!notes && client.notes) setNotes(client.notes);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanName = clientName.trim();
    if (!cleanName) {
      setError('Escribe el nombre de la clienta.');
      return;
    }

    const finalServices = customService.trim()
      ? Array.from(new Set([...services, customService.trim()]))
      : services;

    if (finalServices.length === 0) {
      setError('Selecciona al menos un tipo de trabajo.');
      return;
    }

    if (conflictingAppointment) {
      setError(formatConflictMessage(conflictingAppointment));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          clientName: cleanName,
          clientPhone: clientPhone.trim(),
          date,
          time,
          services: finalServices,
          notes: notes.trim(),
        },
        initialAppointment?.id
      );
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cita.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#24172D]/35 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: '100%', opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.7 }}
            transition={{ type: 'spring', damping: 30, stiffness: 330 }}
            className="relative w-full max-w-md sm:max-w-xl bg-[#FAF8FC] rounded-t-[30px] sm:rounded-[30px] border-t sm:border border-[#EAE1F5] p-5 pb-7 safe-bottom shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            <div className="w-10 h-1.5 bg-[#DFD2F2] rounded-full mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F2EBFA] text-[#5B3272] flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#24172D]">
                  {initialAppointment ? 'Editar cita' : 'Nueva cita'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="w-11 h-11 rounded-full bg-white border border-[#EAE1F5] text-[#665574] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Client name + frequent client autocomplete chips */}
              <div className="bg-white rounded-[22px] border border-[#EAE1F5] p-4 shadow-pearl space-y-3">
                <div>
                  <label
                    htmlFor="appt-client-name"
                    className="block text-[14px] font-bold text-[#5B3272] mb-1.5"
                  >
                    Nombre de la clienta
                  </label>
                  <input
                    id="appt-client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ej. Doña Carmen"
                    autoComplete="name"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D] placeholder:text-[#9A8AAE] focus:outline-none focus:border-[#5B3272] focus:ring-2 focus:ring-[#E7DBF6]"
                  />
                </div>

                {!initialAppointment && matchingClients.length > 0 && (
                  <div>
                    <p className="text-[12px] font-semibold text-[#665574] mb-1.5">
                      Clientas frecuentes (toca para rellenar):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {matchingClients.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => selectFrequentClient(c)}
                          className="min-h-[36px] px-3 py-1 rounded-full bg-[#F2EBFA] border border-[#DFD2F2] text-[13px] font-semibold text-[#5B3272] active:scale-95 transition-transform cursor-pointer"
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="appt-client-phone"
                    className="block text-[14px] font-bold text-[#5B3272] mb-1.5"
                  >
                    Celular / WhatsApp <span className="font-normal text-[#665574]">(opcional)</span>
                  </label>
                  <input
                    id="appt-client-phone"
                    type="tel"
                    inputMode="tel"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="Ej. 310 456 7890"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D] placeholder:text-[#9A8AAE] focus:outline-none focus:border-[#5B3272] focus:ring-2 focus:ring-[#E7DBF6] tabular-nums"
                  />
                </div>
              </div>

              {/* Date & time */}
              <div className="bg-white rounded-[22px] border border-[#EAE1F5] p-4 shadow-pearl space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="appt-date" className="text-[14px] font-bold text-[#5B3272]">
                      Fecha
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDate(today)}
                        className={`px-3 py-1 rounded-full text-[13px] font-bold border cursor-pointer ${
                          date === today
                            ? 'bg-[#5B3272] text-white border-[#5B3272]'
                            : 'bg-[#F2EBFA] text-[#5B3272] border-[#DFD2F2]'
                        }`}
                      >
                        Hoy
                      </button>
                      <button
                        type="button"
                        onClick={() => setDate(tomorrow)}
                        className={`px-3 py-1 rounded-full text-[13px] font-bold border cursor-pointer ${
                          date === tomorrow
                            ? 'bg-[#5B3272] text-white border-[#5B3272]'
                            : 'bg-[#F2EBFA] text-[#5B3272] border-[#DFD2F2]'
                        }`}
                      >
                        Mañana
                      </button>
                    </div>
                  </div>
                  <input
                    id="appt-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D] focus:outline-none focus:border-[#5B3272]"
                  />
                </div>

                <div>
                  <label htmlFor="appt-time" className="block text-[14px] font-bold text-[#5B3272] mb-1.5">
                    Hora
                  </label>
                  <input
                    id="appt-time"
                    type="time"
                    value={time}
                    onChange={(e) => {
                      setError(null);
                      setTime(e.target.value);
                    }}
                    className={`w-full min-h-[48px] px-3.5 rounded-xl bg-[#FAF8FC] border text-[17px] text-[#24172D] focus:outline-none ${
                      conflictingAppointment
                        ? 'border-[#C95B7B] bg-[#FFF7F9] focus:border-[#9B4760]'
                        : 'border-[#DFD2F2] focus:border-[#5B3272]'
                    }`}
                  />
                  <div className="flex gap-1.5 overflow-x-auto sm:flex-wrap no-scrollbar pt-2">
                    {QUICK_TIME_SLOTS.map((slot) => {
                      const active = time === slot.value;
                      const slotConflict = findConflictingAppointment(
                        appointments,
                        date,
                        slot.value,
                        initialAppointment?.id
                      );
                      return (
                        <button
                          key={slot.value}
                          type="button"
                          onClick={() => {
                            setError(null);
                            setTime(slot.value);
                          }}
                          title={
                            slotConflict
                              ? `Ocupado por ${slotConflict.clientName} (${formatTime12h(slotConflict.time)})`
                              : `Disponible: ${slot.label}`
                          }
                          className={`shrink-0 min-h-[38px] px-3 rounded-full text-[13px] font-bold border cursor-pointer transition-colors inline-flex items-center gap-1 ${
                            active && slotConflict
                              ? 'bg-[#9B4760] text-white border-[#9B4760]'
                              : active
                              ? 'bg-[#5B3272] text-white border-[#5B3272]'
                              : slotConflict
                              ? 'bg-[#F5F1F8] text-[#9A8AAE] border-[#EAE1F5] line-through'
                              : 'bg-[#FAF8FC] text-[#5B3272] border-[#DFD2F2] hover:bg-[#F2EBFA]'
                          }`}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>

                  {conflictingAppointment && (
                    <div
                      role="alert"
                      className="mt-3 rounded-2xl bg-[#FDF2F5] border border-[#F0C8D4] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-5 h-5 text-[#9B4760] shrink-0 mt-0.5" />
                        <p className="text-[14px] font-medium text-[#7D2E46] leading-snug">
                          {formatConflictMessage(conflictingAppointment)}
                        </p>
                      </div>
                      {suggestedTime && (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setTime(suggestedTime);
                          }}
                          className="min-h-[42px] px-4 rounded-xl bg-white border border-[#E6B5C4] text-[#5B3272] font-bold text-[14px] inline-flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-transform"
                        >
                          <Clock className="w-4 h-4" />
                          Usar {formatTime12h(suggestedTime)} (disponible)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Services */}
              <div className="bg-white rounded-[22px] border border-[#EAE1F5] p-4 shadow-pearl space-y-3">
                <p className="text-[14px] font-bold text-[#5B3272]">
                  Tipo de trabajo <span className="font-normal text-[#665574]">(puedes elegir varios)</span>
                </p>

                <div className="flex flex-wrap gap-2">
                  {SERVICE_PRESETS.map((preset) => {
                    const selected = services.includes(preset.name);
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => toggleService(preset.name)}
                        className={`min-h-[42px] px-3.5 py-1.5 rounded-full text-[14px] font-semibold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#5B3272] text-white border-[#5B3272] shadow-xs'
                            : 'bg-[#FAF8FC] text-[#24172D] border-[#DFD2F2]'
                        }`}
                      >
                        {selected && <Check className="w-4 h-4" />}
                        {preset.name}
                      </button>
                    );
                  })}

                  {/* Show any custom services not in presets */}
                  {services
                    .filter((s) => !SERVICE_PRESETS.some((p) => p.name === s))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleService(custom)}
                        className="min-h-[42px] px-3.5 py-1.5 rounded-full text-[14px] font-semibold bg-[#5B3272] text-white border border-[#5B3272] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        {custom}
                      </button>
                    ))}
                </div>

                {/* Add custom service */}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={customService}
                    onChange={(e) => setCustomService(e.target.value)}
                    placeholder="Agregar otro servicio..."
                    className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D] placeholder:text-[#9A8AAE] focus:outline-none focus:border-[#5B3272]"
                  />
                  <button
                    type="button"
                    onClick={addCustomService}
                    aria-label="Agregar servicio personalizado"
                    className="w-12 min-h-[46px] rounded-xl bg-[#F2EBFA] border border-[#DFD2F2] text-[#5B3272] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Notes */}
              <div className="bg-white rounded-[22px] border border-[#EAE1F5] p-4 shadow-pearl">
                <label htmlFor="appt-notes" className="block text-[14px] font-bold text-[#5B3272] mb-1.5">
                  Notas <span className="font-normal text-[#665574]">(tono de tinte, detalles, etc.)</span>
                </label>
                <textarea
                  id="appt-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Tono 7.1 sin amoníaco, prefiere lavado tibio..."
                  className="w-full p-3.5 rounded-xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D] placeholder:text-[#9A8AAE] focus:outline-none focus:border-[#5B3272] resize-none"
                />
              </div>

              {error && (
                <p className="text-[14px] font-semibold text-[#9B4760] bg-[#FBEFF3] border border-[#EED6DE] px-4 py-3 rounded-2xl">
                  {error}
                </p>
              )}

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={saving || Boolean(conflictingAppointment)}
                className="w-full min-h-[54px] rounded-2xl bg-[#5B3272] hover:bg-[#452459] text-white font-bold text-[17px] shadow-plum-lg disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {saving
                  ? 'Guardando...'
                  : initialAppointment
                  ? 'Guardar cambios'
                  : 'Guardar cita'}
              </motion.button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
