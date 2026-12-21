import { describe, expect, it } from 'vitest';
import { cleanPayload } from './sanitize';
import { formatCurrency, formatNumber } from './format';
import { buildCsvContent } from './csv';

describe('shared/utils', () => {
  describe('cleanPayload', () => {
    it('strips undefined and null while preserving falsy primitives and Date', () => {
      const now = new Date('2026-01-01T00:00:00.000Z');
      const input = {
        a: 0,
        b: false,
        c: '',
        d: undefined,
        e: null,
        f: now,
        nested: { x: 1, y: undefined, z: null },
        list: [1, undefined, { keep: 'ok', drop: null }],
      };

      expect(cleanPayload(input)).toEqual({
        a: 0,
        b: false,
        c: '',
        f: now,
        nested: { x: 1 },
        list: [1, { keep: 'ok' }],
      });
    });
  });

  describe('format', () => {
    it('formats numbers safely for null/undefined', () => {
      expect(formatNumber(null)).toBe('0');
      expect(formatNumber(undefined)).toBe('0');
      expect(formatNumber(1234)).toContain('1');
    });

    it('formats ARS currency values', () => {
      const formatted = formatCurrency(1500.5);
      expect(formatted).toContain('1.500,50');
    });
  });

  describe('buildCsvContent', () => {
    it('escapes quotes, commas, and newlines', () => {
      const csv = buildCsvContent(
        ['Nombre', 'Nota'],
        [
          ['Juan, "El Rápido"', 'Línea 1\nLínea 2'],
          ['Ana', null],
        ]
      );

      expect(csv).toBe(
        'Nombre,Nota\n"Juan, ""El Rápido""","Línea 1\nLínea 2"\nAna,'
      );
    });
  });
});
