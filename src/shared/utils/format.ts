const DEFAULT_LOCALE = 'es-AR';
const DEFAULT_CURRENCY = 'ARS';

export const formatNumber = (
  value: number | null | undefined,
  options?: Intl.NumberFormatOptions
): string => {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return numeric.toLocaleString(DEFAULT_LOCALE, options);
};

export const formatCurrency = (
  value: number | null | undefined,
  options?: Intl.NumberFormatOptions
): string => {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return numeric.toLocaleString(DEFAULT_LOCALE, {
    style: 'currency',
    currency: DEFAULT_CURRENCY,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    ...options,
  });
};
