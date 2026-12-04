import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarPlus, MessageCircle, Phone, Plus, Search, Trash2, UserRound, X } from 'lucide-react';
import { Client, ClientInput } from '../types';
import { formatShortDateES } from '../utils/dates';
import { buildTelUrl, buildWhatsAppDirectUrl } from '../utils/whatsapp';

interface ClientsViewProps {
  clients: Client[];
  onBookForClient: (client: Client) => void;
  onCreateClient: (input: ClientInput) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
}

export function ClientsView({
  clients,
  onBookForClient,
  onCreateClient,
  onDeleteClient,
}: ClientsViewProps) {
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.notes.toLowerCase().includes(q)
    );
  }, [clients, query]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onCreateClient({
        name: name.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
      });
      setName('');
      setPhone('');
      setNotes('');
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + search */}
      <div className="bg-white rounded-[24px] border border-[#EAE1F5] p-4 shadow-pearl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#24172D]">
              Mis Clientas
            </h2>
            <p className="text-[14px] text-[#665574]">
              Se guardan solas al agendar una cita
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => setShowAdd((v) => !v)}
            className="min-h-[44px] px-4 rounded-2xl bg-[#F2EBFA] border border-[#DFD2F2] text-[#5B3272] font-bold text-[14px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showAdd ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showAdd ? 'Cerrar' : 'Agregar'}
          </motion.button>
        </div>

        <div className="relative">
          <Search className="w-5 h-5 text-[#9E7EC8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar clienta por nombre o celular..."
            className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D] placeholder:text-[#9A8AAE] focus:outline-none focus:border-[#5B3272]"
          />
        </div>
      </div>

      {/* Inline add client card */}
      <AnimatePresence>
        {showAdd && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleAddSubmit}
            className="overflow-hidden"
          >
            <div className="bg-white rounded-[24px] border border-[#DFD2F2] p-4 shadow-pearl space-y-3">
              <p className="text-[15px] font-bold text-[#5B3272]">Nueva clienta frecuente</p>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre completo"
                required
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D]"
              />
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Celular / WhatsApp"
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D]"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferencias (ej. tinte 7.1, corte en capas)"
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#FAF8FC] border border-[#DFD2F2] text-[17px] text-[#24172D]"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] rounded-2xl bg-[#5B3272] text-white font-bold text-[16px] cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar clienta'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Client list */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((client) => {
            const waUrl = buildWhatsAppDirectUrl(client.phone, client.name);
            const telUrl = buildTelUrl(client.phone);
            const confirming = confirmDeleteId === client.id;

            return (
              <motion.div
                key={client.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-[22px] border border-[#EAE1F5] p-4 shadow-pearl"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-[#F2EBFA] text-[#5B3272] font-display text-xl font-bold flex items-center justify-center shrink-0">
                      {client.name.trim().charAt(0).toUpperCase() || <UserRound className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[18px] font-bold text-[#24172D] truncate">
                        {client.name}
                      </h3>
                      <p className="text-[14px] text-[#665574] tabular-nums">
                        {client.phone || 'Sin teléfono guardado'}
                      </p>
                    </div>
                  </div>

                  <span className="text-[12px] font-bold text-[#5B3272] bg-[#F2EBFA] border border-[#DFD2F2] px-2.5 py-1 rounded-full shrink-0">
                    {client.visitCount} {client.visitCount === 1 ? 'cita' : 'citas'}
                  </span>
                </div>

                {(client.lastVisitDate || client.notes) && (
                  <div className="mt-3 pt-2.5 border-t border-[#F4EFF9] text-[14px] text-[#665574] space-y-1">
                    {client.lastVisitDate && (
                      <p>
                        Última visita:{' '}
                        <span className="font-semibold text-[#24172D]">
                          {formatShortDateES(client.lastVisitDate)}
                        </span>
                        {client.lastServices && client.lastServices.length > 0 && (
                          <span> · {client.lastServices.join(', ')}</span>
                        )}
                      </p>
                    )}
                    {client.notes && <p className="italic">{client.notes}</p>}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() => onBookForClient(client)}
                    className="flex-1 min-w-[130px] min-h-[46px] px-3.5 rounded-2xl bg-[#5B3272] text-white font-bold text-[14px] inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
                  >
                    <CalendarPlus className="w-4 h-4" />
                    Nueva cita
                  </button>

                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`WhatsApp a ${client.name}`}
                      className="min-h-[46px] px-3.5 rounded-2xl bg-[#E8F7EF] border border-[#BDE5CF] text-[#1E7E4E] font-bold text-[14px] inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp
                    </a>
                  )}

                  {telUrl && (
                    <a
                      href={telUrl}
                      aria-label={`Llamar a ${client.name}`}
                      className="w-[46px] min-h-[46px] rounded-2xl bg-[#F2EBFA] border border-[#DFD2F2] text-[#5B3272] inline-flex items-center justify-center"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (!confirming) {
                        setConfirmDeleteId(client.id);
                      } else {
                        setConfirmDeleteId(null);
                        void onDeleteClient(client.id);
                      }
                    }}
                    aria-label="Eliminar clienta"
                    className={`min-h-[46px] px-3 rounded-2xl border inline-flex items-center justify-center cursor-pointer transition-colors ${
                      confirming
                        ? 'bg-[#9B4760] border-[#9B4760] text-white text-[13px] font-bold'
                        : 'bg-[#FBEFF3] border-[#EED6DE] text-[#9B4760]'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                    {confirming && <span className="ml-1">Borrar</span>}
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-[24px] border border-[#EAE1F5] p-8 text-center shadow-pearl">
          <p className="text-[16px] font-semibold text-[#24172D]">No hay clientas aquí</p>
          <p className="text-[14px] text-[#665574] mt-1">
            Cada vez que guardes una cita, la clienta aparecerá automáticamente en esta lista.
          </p>
        </div>
      )}
    </div>
  );
}
