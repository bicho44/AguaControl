export interface ComprobanteRef {
  puntoVenta?: number | string | null;
  numeroComprobante?: number | string | null;
  numero?: number | string | null;
}

/**
 * Formats an Argentine fiscal/delivery document number as `0000-00000000`.
 * Falls back to `numero` (legacy) or `'S/N'` when parts are missing.
 */
export const formatComprobanteNumber = (
  puntoVenta?: number | string | null,
  numero?: number | string | null,
  fallback = 'S/N'
): string => {
  const hasPv = puntoVenta !== undefined && puntoVenta !== null && String(puntoVenta) !== '';
  const hasNum = numero !== undefined && numero !== null && String(numero) !== '';

  if (hasPv && hasNum) {
    return `${String(puntoVenta).padStart(4, '0')}-${String(numero).padStart(8, '0')}`;
  }
  if (hasNum) return String(numero);
  return fallback;
};

/** Formats a factura/remito object using `numeroComprobante` or legacy `numero`. */
export const formatFacturaNumber = (item: ComprobanteRef): string => {
  if (item.puntoVenta !== undefined && item.numeroComprobante !== undefined) {
    return formatComprobanteNumber(item.puntoVenta, item.numeroComprobante);
  }
  if (item.puntoVenta !== undefined && item.numero !== undefined) {
    return formatComprobanteNumber(item.puntoVenta, item.numero);
  }
  return item.numero !== undefined && item.numero !== null && String(item.numero) !== ''
    ? String(item.numero)
    : 'S/N';
};

/** Computes the next available `(puntoVenta, numeroComprobante)` for a list of invoices. */
export const getNextFacturaSequence = (
  facturas: Array<{ puntoVenta?: number; numeroComprobante?: number }>
): { pv: number; nc: number } => {
  const lastPv = facturas.length > 0 ? facturas[facturas.length - 1].puntoVenta || 1 : 1;
  const fncs = facturas
    .filter(f => f.puntoVenta === lastPv)
    .map(f => f.numeroComprobante || 0);
  return { pv: lastPv, nc: fncs.length > 0 ? Math.max(...fncs) + 1 : 1 };
};

/** Finds the lowest unused positive integer number for a given `puntoVenta`. */
export const getNextRemitoNumber = (
  remitos: Array<{ puntoVenta?: string | number; numero?: string | number }>,
  puntoVenta: string | number
): number => {
  const pvNum = parseInt(String(puntoVenta), 10);
  const usedNumbers = new Set<number>(
    remitos
      .filter(r => parseInt(String(r.puntoVenta), 10) === pvNum)
      .map(r => parseInt(String(r.numero), 10) || 0)
  );
  let nextNum = usedNumbers.size > 0 ? Math.max(...Array.from(usedNumbers)) + 1 : 1;
  while (usedNumbers.has(nextNum)) {
    nextNum++;
  }
  return nextNum;
};
