import { ServiceItem } from '../types';

export const MAX_PRICE_COP = 100_000_000;

/** Folds accents/case and collapses spaces so "Peinado  Élite" matches "peinado elite". */
export function normalizeServiceName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

/** Formats whole pesos as COP: 45000 -> "$45.000". */
export function formatCop(amount: number): string {
  return `$${Math.round(amount).toLocaleString('es-CO')}`;
}

/** Digits-only parsing for price inputs ("$ 45.000" -> 45000). Empty or invalid -> undefined. */
export function parsePriceInput(text: string): number | undefined {
  const digits = text.replace(/\D/g, '');
  if (!digits) return undefined;
  const value = Number(digits);
  if (!Number.isSafeInteger(value) || value > MAX_PRICE_COP) return undefined;
  return value;
}

/** Sum of catalog prices for the selected names. Names outside the catalog add 0. */
export function suggestedPrice(selected: string[], catalog: ServiceItem[]): number {
  const priceByName = new Map(catalog.map((s) => [normalizeServiceName(s.name), s.price]));
  const seen = new Set<string>();
  let total = 0;
  for (const name of selected) {
    const key = normalizeServiceName(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    total += priceByName.get(key) ?? 0;
  }
  return total;
}

/** Case/accent-insensitive lookup of a catalog entry by name. */
export function findCatalogService(name: string, catalog: ServiceItem[]): ServiceItem | undefined {
  const key = normalizeServiceName(name);
  return catalog.find((s) => normalizeServiceName(s.name) === key);
}
