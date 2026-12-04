import { FormEvent, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { QUICK_WORK_CHIPS } from '../constants/services';
import { revealRef, useHighlightedId } from '../context/HighlightContext';
import { ServiceItem, ServiceItemInput } from '../types';
import { formatCop, normalizeServiceName, parsePriceInput } from '../utils/pricing';

interface ServicesCatalogProps {
  services: ServiceItem[];
  onSave: (input: ServiceItemInput, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const NEW_ENTRY = 'new';

export function ServicesCatalog({ services, onSave, onDelete }: ServicesCatalogProps) {
  const highlightedId = useHighlightedId();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const suggestions = useMemo(() => {
    const known = new Set(services.map((s) => normalizeServiceName(s.name)));
    return QUICK_WORK_CHIPS.filter((chip) => !known.has(normalizeServiceName(chip)));
  }, [services]);

  const closeEditor = () => {
    setEditingId(null);
    setConfirmDelete(false);
    setError(null);
  };

  const openEditor = (id: string, name: string, price: number) => {
    setEditingId(id);
    setDraftName(name);
    setDraftPrice(price > 0 ? String(price) : '');
    setConfirmDelete(false);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const name = draftName.trim();
    if (!name) {
      setError('Escribe el nombre del servicio.');
      return;
    }
    const price = draftPrice.trim() ? parsePriceInput(draftPrice) : 0;
    if (price === undefined) {
      setError('Revisa el precio: usa solo números, sin puntos ni letras.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave({ name, price }, editingId === NEW_ENTRY ? undefined : editingId);
      closeEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el servicio.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!editingId || editingId === NEW_ENTRY) return;
    setBusy(true);
    setError(null);
    try {
      await onDelete(editingId);
      closeEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el servicio.');
    } finally {
      setBusy(false);
    }
  };

  const parsedPreview = draftPrice.trim() ? parsePriceInput(draftPrice) : undefined;

  return (
    <div className="g-card g-card-soft rounded-[20px] p-4 space-y-3">
      <div>
        <h2 className="text-[16px] font-semibold">Mis servicios y precios</h2>
        <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
          El precio se sugiere solo al agendar y siempre lo puedes cambiar en cada cita.
        </p>
      </div>

      {services.length === 0 && !editingId && (
        <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>
          Aún no tienes servicios. Agrega el primero o toca una sugerencia.
        </p>
      )}

      <ul className="space-y-2">
        {services.map((service) => (
          <li key={service.id}>
            <button
              ref={highlightedId === service.id ? revealRef : undefined}
              type="button"
              onClick={() => openEditor(service.id, service.name, service.price)}
              aria-label={`Editar ${service.name}`}
              className={`w-full min-h-[48px] px-4 rounded-[14px] flex items-center justify-between gap-3 text-left cursor-pointer transition-all duration-200 active:scale-[0.99] ${
                highlightedId === service.id ? 'g-flash' : ''
              }`}
              style={{
                backgroundColor:
                  editingId === service.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              }}
            >
              <span className="text-[15px] font-semibold truncate">{service.name}</span>
              <span className="text-[15px] font-bold tabular-nums shrink-0">
                {service.price > 0 ? formatCop(service.price) : 'Sin precio'}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {editingId ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 pt-3 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1.5">
            <label htmlFor="service-name" className="text-[14px] font-semibold block">
              Nombre del servicio
            </label>
            <input
              id="service-name"
              type="text"
              autoFocus
              value={draftName}
              maxLength={60}
              onChange={(e) => setDraftName(e.target.value.replace(/,/g, ' '))}
              placeholder="Ej. Tinte"
              className="g-input w-full rounded-[14px] px-4"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="service-price" className="text-[14px] font-semibold block">
              Precio (COP)
            </label>
            <input
              id="service-price"
              type="text"
              inputMode="numeric"
              value={draftPrice}
              onChange={(e) => setDraftPrice(e.target.value.replace(/\D/g, ''))}
              placeholder="Ej. 100000"
              className="g-input w-full rounded-[14px] px-4 tabular-nums"
            />
            {parsedPreview !== undefined && parsedPreview > 0 && (
              <p
                className="text-[13px] font-semibold tabular-nums"
                style={{ color: 'var(--text-secondary)' }}
              >
                {formatCop(parsedPreview)}
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[12px] p-2.5 text-[14px] font-medium"
              style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
            >
              {error}
            </div>
          )}

          {confirmDelete ? (
            <div
              className="rounded-[14px] p-3 space-y-2"
              style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
            >
              <p className="text-[14px] font-semibold">
                ¿Eliminar «{draftName.trim() || 'este servicio'}»? Tus citas anteriores no cambian.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                  className="g-btn-secondary rounded-[14px] text-[15px] cursor-pointer"
                >
                  No, conservar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDelete()}
                  className="min-h-[48px] rounded-[14px] text-[15px] font-semibold cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--danger-text)', color: 'var(--bg-surface)' }}
                >
                  {busy ? 'Eliminando…' : 'Sí, eliminar'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={closeEditor}
                  className="g-btn-secondary rounded-[14px] text-[15px] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="g-btn-primary rounded-[14px] text-[15px] cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Guardando…' : 'Guardar'}
                </button>
              </div>
              {editingId !== NEW_ENTRY && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                  className="w-full min-h-[48px] rounded-[14px] text-[15px] font-semibold cursor-pointer"
                  style={{ color: 'var(--danger-text)' }}
                >
                  Eliminar servicio
                </button>
              )}
            </>
          )}
        </form>
      ) : (
        <>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => openEditor(NEW_ENTRY, chip, 0)}
                  className="min-h-[48px] px-4 rounded-full text-[14px] font-semibold cursor-pointer active:scale-[0.97]"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  + {chip}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => openEditor(NEW_ENTRY, '', 0)}
            className="g-btn-secondary w-full rounded-[14px] flex items-center justify-center gap-2 text-[15px] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar servicio</span>
          </button>
        </>
      )}
    </div>
  );
}
