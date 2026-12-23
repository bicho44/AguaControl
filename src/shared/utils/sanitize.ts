/**
 * Recursively strips `undefined` and `null` properties from objects and arrays
 * before writing payloads to Firestore.
 *
 * Preserves Date instances and primitive falsy values (0, false, '').
 */
export const cleanPayload = <T>(value: T): T => {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value;

  if (Array.isArray(value)) {
    return value
      .map(item => cleanPayload(item))
      .filter(item => item !== undefined) as unknown as T;
  }

  if (typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    Object.keys(value as Record<string, unknown>).forEach(key => {
      const prop = (value as Record<string, unknown>)[key];
      if (prop !== undefined && prop !== null) {
        cleaned[key] = cleanPayload(prop);
      }
    });
    return cleaned as T;
  }

  return value;
};

/** Backwards-compatible alias for cleanPayload. */
export const cleanUndefineds = cleanPayload;

/** Strips all non-digit characters from a CUIT/CUIL string. */
export const sanitizeCuit = (value: string = ''): string => value.replace(/\D/g, '');

/** Formats an 11-digit CUIT/CUIL string as `XX-XXXXXXXX-X`. */
export const formatCuit = (value: string = ''): string => {
  const digits = sanitizeCuit(value).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 10) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`;
};

