import { FormEvent, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { revealRef, useHighlightedId } from '../context/HighlightContext';
import { Appointment, Client, ClientInput } from '../types';
import { formatLongDateES, formatShortDateES, formatTime12h } from '../utils/dates';
import { EASE_FLUID } from '../utils/motion';
import { buildTelUrl, buildWhatsAppDirectUrl } from '../utils/whatsapp';

interface ClientsViewProps {
  clients: Client[];
  appointments: Appointment[];
  onCreateClient: (input: ClientInput) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
  onBookForClient: (client: Client) => void;
}

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function ClientsView({
  clients,
  appointments,
  onCreateClient,
  onDeleteClient,
  onBookForClient,
}: ClientsViewProps) {
  const highlightedId = useHighlightedId();
  const [query, setQuery] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const filtered = useMemo(() => {
    const q = normalize(query);
    const digits = query.replace(/\D/g, '');
    return [...clients]
      .filter((c) => {
        if (!q) return true;
        if (normalize(c.name).includes(q)) return true;
        if (digits && c.phone.replace(/\D/g, '').includes(digits)) return true;
        return false;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [clients, query]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId]
  );

  const clientHistory = useMemo(() => {
    if (!selectedClient) return [];
    const normSel = normalize(selectedClient.name);
    return appointments
      .filter(
        (a) =>
          a.status !== 'cancelled' &&
          (a.clientId === selectedClient.id || normalize(a.clientName) === normSel)
      )
      .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  }, [appointments, selectedClient]);

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    try {
      await onCreateClient({
        name: newName.trim(),
        phone: newPhone.trim(),
        notes: newNotes.trim(),
      });
      setNewName('');
      setNewPhone('');
      setNewNotes('');
      setAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  if (selectedClient) {
    const waUrl = buildWhatsAppDirectUrl(selectedClient.phone, selectedClient.name);
    const telUrl = buildTelUrl(selectedClient.phone);

    return (
      <motion.div
        key={selectedClient.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_FLUID }}
        className="space-y-4"
      >
        <button
          type="button"
          onClick={() => {
            setSelectedClientId(null);
            setConfirmDelete(false);
          }}
          className="min-h-[48px] inline-flex items-center gap-1.5 text-[15px] font-bold cursor-pointer transition-opacity hover:opacity-85"
          style={{ color: 'var(--accent)' }}
        >
          <ChevronLeft className="w-5 h-5" />
          <span>Volver a Clientes</span>
        </button>

        <div className="g-card g-card-soft rounded-[20px] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[22px] font-bold leading-tight break-words">
                {selectedClient.name}
              </h2>
              <div className="text-[15px] mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {selectedClient.phone ? (
                  telUrl ? (
                    <a
                      href={telUrl}
                      className="inline-flex items-center gap-1.5 underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      <Phone className="w-4 h-4" />
                      <span>{selectedClient.phone}</span>
                    </a>
                  ) : (
                    selectedClient.phone
                  )
                ) : (
                  'Sin teléfono guardado'
                )}
              </div>
            </div>

            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Escribir por WhatsApp a ${selectedClient.name}`}
                className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all duration-200 hover:scale-105 hover:shadow-md active:scale-95"
                style={{ backgroundColor: 'var(--wa-bg)', color: 'var(--wa-text)' }}
              >
                <MessageCircle className="w-5 h-5" />
              </a>
            )}
          </div>

          {selectedClient.notes && (
            <div
              className="rounded-[14px] p-3.5 text-[15px]"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>Notas:</strong>{' '}
              {selectedClient.notes}
            </div>
          )}

          <button
            type="button"
            onClick={() => onBookForClient(selectedClient)}
            className="g-btn-primary w-full rounded-[14px] flex items-center justify-center gap-2 text-[16px] cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Agendar nueva cita</span>
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="text-[15px] font-bold px-1">
            Historial de citas ({clientHistory.length})
          </div>
          {clientHistory.length > 0 ? (
            clientHistory.map((appt) => (
              <div
                key={appt.id}
                className="g-card g-card-soft rounded-[16px] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[16px] font-semibold truncate">
                    {appt.services.filter(Boolean).join(', ') || 'Cita general'}
                  </div>
                  <div className="text-[14px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {formatLongDateES(appt.date)} · {formatTime12h(appt.time)}
                  </div>
                </div>
                {typeof appt.price === 'number' && appt.price > 0 && (
                  <span className="text-[15px] font-bold tabular-nums shrink-0">
                    ${appt.price.toLocaleString('es-CO')}
                  </span>
                )}
              </div>
            ))
          ) : (
            <div
              className="rounded-[16px] p-4 text-[14px]"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
            >
              Aún no tiene citas registradas en este periodo.
            </div>
          )}
        </div>

        <div className="pt-2">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="w-full min-h-[48px] rounded-[14px] flex items-center justify-center gap-2 font-semibold text-[15px] cursor-pointer transition-all duration-200 hover:brightness-95 active:scale-[0.99]"
              style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
            >
              <Trash2 className="w-4 h-4" />
              <span>Eliminar cliente</span>
            </button>
          ) : (
            <div
              className="rounded-[16px] p-4 space-y-3"
              style={{ backgroundColor: 'var(--danger-bg)' }}
            >
              <p className="text-[15px]" style={{ color: 'var(--text-primary)' }}>
                ¿Seguro que quieres eliminar a <strong>{selectedClient.name}</strong> de tu
                directorio?
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="g-btn-secondary rounded-[12px] text-[15px] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteClient(selectedClient.id);
                    setSelectedClientId(null);
                    setConfirmDelete(false);
                  }}
                  className="min-h-[48px] rounded-[12px] font-bold text-[15px] cursor-pointer transition-all duration-200 hover:brightness-95 active:scale-[0.99]"
                  style={{
                    backgroundColor: 'var(--danger-solid)',
                    color: 'var(--danger-on)',
                  }}
                >
                  Sí, eliminar
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      key="client-list"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_FLUID }}
      className="space-y-4"
    >
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre o teléfono..."
            className="g-input w-full rounded-[14px] pl-11 pr-4"
          />
        </div>
        <button
          type="button"
          aria-label="Agregar cliente"
          onClick={() => setAddOpen((prev) => !prev)}
          className="g-btn-secondary w-12 h-[50px] rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer"
        >
          {addOpen ? <X className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {addOpen && (
          <motion.div
            key="add-client-panel"
            initial={{ opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -6 }}
            transition={{ duration: 0.24, ease: EASE_FLUID }}
            className="overflow-hidden"
          >
            <form onSubmit={handleAddSubmit} className="g-card g-card-soft rounded-[20px] p-4 space-y-3">
              <h3 className="text-[17px] font-bold">Nuevo cliente</h3>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nombre completo *"
                className="g-input w-full rounded-[14px] px-4"
              />
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Teléfono (opcional)"
                className="g-input w-full rounded-[14px] px-4 tabular-nums"
              />
              <textarea
                rows={2}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Notas (tinte preferido, alergias...)"
                className="g-input w-full rounded-[14px] p-3"
              />
              <button
                type="submit"
                disabled={saving}
                className="g-btn-primary w-full rounded-[14px] text-[16px] cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Guardando…' : 'Guardar cliente'}
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="text-[14px] px-1" style={{ color: 'var(--text-secondary)' }}>
        {filtered.length} {filtered.length === 1 ? 'cliente' : 'clientes'} (se guardan
        automáticamente al agendar)
      </div>

      {filtered.length > 0 ? (
        <div className="space-y-2.5">
          {filtered.map((client) => (
            <button
              key={client.id}
              ref={highlightedId === client.id ? revealRef : undefined}
              type="button"
              onClick={() => setSelectedClientId(client.id)}
              className={`group g-card g-card-interactive w-full text-left rounded-[18px] p-4 flex items-center justify-between gap-3 cursor-pointer ${
                highlightedId === client.id ? 'g-flash' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="text-[17px] font-semibold truncate">{client.name}</div>
                <div
                  className="text-[14px] tabular-nums mt-0.5 truncate"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {client.phone || 'Sin teléfono'}
                  {client.lastVisitDate ? ` · Última: ${formatShortDateES(client.lastVisitDate)}` : ''}
                </div>
              </div>
              <ChevronRight
                className="w-5 h-5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                style={{ color: 'var(--text-muted)' }}
              />
            </button>
          ))}
        </div>
      ) : (
        <div
          className="g-card g-card-soft rounded-[20px] p-6 text-center text-[15px]"
          style={{ color: 'var(--text-secondary)' }}
        >
          No encontramos clientes con esa búsqueda.
        </div>
      )}
    </motion.div>
  );
}
