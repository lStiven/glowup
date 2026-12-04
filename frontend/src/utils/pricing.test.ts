import { describe, expect, it } from 'vitest';
import { ServiceItem } from '../types';
import {
  findCatalogService,
  formatCop,
  normalizeServiceName,
  parsePriceInput,
  suggestedPrice,
} from './pricing';

function service(name: string, price: number): ServiceItem {
  return { id: name, name, price, createdAt: '', updatedAt: '' };
}

const catalog = [service('Tinte', 100_000), service('Peinado Élite', 50_000)];

describe('suggestedPrice', () => {
  it('sums catalog prices ignoring accents, case and extra spaces', () => {
    expect(suggestedPrice(['tinte', '  peinado   elite '], catalog)).toBe(150_000);
  });

  it('adds 0 for services outside the catalog and counts repeats once', () => {
    expect(suggestedPrice(['Tinte', 'TINTE', 'Corte raro'], catalog)).toBe(100_000);
  });

  it('is 0 for an empty selection or empty catalog', () => {
    expect(suggestedPrice([], catalog)).toBe(0);
    expect(suggestedPrice(['Tinte'], [])).toBe(0);
  });
});

describe('parsePriceInput', () => {
  it('keeps only digits so pasted COP formats work', () => {
    expect(parsePriceInput('$ 120.000')).toBe(120_000);
  });

  it('returns undefined for empty, non numeric or absurdly large values', () => {
    expect(parsePriceInput('')).toBeUndefined();
    expect(parsePriceInput('abc')).toBeUndefined();
    expect(parsePriceInput('100000001')).toBeUndefined();
  });

  it('treats 0 as a valid amount', () => {
    expect(parsePriceInput('0')).toBe(0);
  });
});

describe('formatCop', () => {
  it('uses Colombian thousands separators with the peso sign', () => {
    expect(formatCop(120_000)).toBe('$120.000');
    expect(formatCop(1_500_000)).toBe('$1.500.000');
  });
});

describe('catalog lookup', () => {
  it('finds a service regardless of accents and case', () => {
    expect(findCatalogService('PEINADO ELITE', catalog)?.price).toBe(50_000);
    expect(findCatalogService('Manicura', catalog)).toBeUndefined();
  });

  it('normalizes names consistently', () => {
    expect(normalizeServiceName('  Uñas  Élite ')).toBe('unas elite');
  });
});
