/**
 * Universal Indonesian & Flexible Currency/Number Parser & Formatter
 * Accurately parses numbers written in:
 * - Indonesian standard: "29.700" -> 29700, "29.700,27" -> 29700.27, "29700,27" -> 29700.27
 * - Calculator/English standard: "29,700.27" -> 29700.27, "29700.27" -> 29700.27, "29,700" -> 29700
 * - Plain digits: "29700" -> 29700
 * - Trailing notation: "29.700,-" -> 29700
 * - Floating artifacts: "29700.270000000004" -> 29700.27
 * - Currency prefix: "Rp 29.700,27" -> 29700.27
 */

export function parseFlexiblePrice(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === 'number') {
    if (isNaN(raw) || !isFinite(raw)) return 0;
    // Round to 2 decimal places to remove floating noise
    return Math.round(raw * 100) / 100;
  }

  let str = String(raw).trim();
  if (!str || str === '-') return 0;

  // 1. Clean currency prefix/suffix and whitespace
  str = str.replace(/^(?:rp\.?|idr)\s*/i, '');
  str = str.replace(/[,.]\s*[-–—]$/, ''); // e.g. "29.700,-" -> "29.700"
  str = str.replace(/\s+/g, ''); // remove any interior spaces e.g. "29 700"

  if (!str) return 0;

  // Support shorthand multipliers like 'k', 'rb', 'jt'
  let multiplier = 1;
  const lower = str.toLowerCase();
  if (lower.endsWith('jt') || lower.endsWith('m') || lower.endsWith('juta')) {
    multiplier = 1000000;
    str = str.replace(/(?:jt|m|juta)$/i, '').trim();
  } else if (lower.endsWith('k') || lower.endsWith('rb') || lower.endsWith('ribu')) {
    multiplier = 1000;
    str = str.replace(/(?:k|rb|ribu)$/i, '').trim();
  }

  // 2. Determine separator structure
  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  let normalized = str;

  if (hasDot && hasComma) {
    const lastDot = str.lastIndexOf('.');
    const lastComma = str.lastIndexOf(',');

    if (lastComma > lastDot) {
      // Indonesian format: dots are thousands, comma is decimal
      // e.g. "29.700,27" or "1.500.000,50"
      normalized = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US / English format: commas are thousands, dot is decimal
      // e.g. "29,700.27" or "1,500,000.50"
      normalized = str.replace(/,/g, '');
    }
  } else if (hasDot) {
    // Only dots present: e.g. "29.700", "1.500.000", "29700.27", "29700.270000000004", "5.5"
    const parts = str.split('.');
    if (parts.length > 2) {
      // Multiple dots: e.g. "1.500.000" -> all are thousand separators
      normalized = str.replace(/\./g, '');
    } else {
      // Exactly one dot: parts[0] . parts[1]
      const [before, after] = parts;

      if (after.length === 3 && before.length >= 1 && before.length <= 3) {
        // e.g. "29.700", "5.000", "850.000" -> thousand separator in Indonesian prices
        normalized = before + after;
      } else if (after.length === 3 && after === '000') {
        // e.g. "29700.000" -> 29700
        normalized = before;
      } else {
        // e.g. "29700.27", "29700.270000000004", "29700.5", "15.75"
        // Here the dot is a decimal separator
        normalized = str;
      }
    }
  } else if (hasComma) {
    // Only commas present: e.g. "29700,27", "29,700", "1,500,000", "29700,270000000004"
    const parts = str.split(',');
    if (parts.length > 2) {
      // Multiple commas: e.g. "1,500,000" -> thousand separators
      normalized = str.replace(/,/g, '');
    } else {
      // Exactly one comma: parts[0] , parts[1]
      const [before, after] = parts;

      if (after.length === 3 && before.length >= 1 && before.length <= 3) {
        // e.g. "29,700" -> thousands separator
        normalized = before + after;
      } else if (after.length === 3 && after === '000') {
        // e.g. "29700,000" -> 29700
        normalized = before;
      } else {
        // e.g. "29700,27", "29700,270000000004", "29700,5"
        // Here comma is decimal separator
        normalized = before + '.' + after;
      }
    }
  }

  // Filter out any non-numeric and non-dot characters
  const cleanNumStr = normalized.replace(/[^0-9.]/g, '');
  const parsed = parseFloat(cleanNumStr);

  if (isNaN(parsed) || !isFinite(parsed)) return 0;

  const total = parsed * multiplier;
  // Round to 2 decimal places to eliminate floating-point noise
  return Math.round(total * 100) / 100;
}

/**
 * Clean Indonesian currency format that only shows decimal if there are decimals (e.g. "29.700" or "29.700,27")
 */
export function formatMoney(val: number | string | null | undefined): string {
  const num = typeof val === 'number' ? Math.round(val * 100) / 100 : parseFlexiblePrice(val);
  if (!num || num <= 0 || isNaN(num)) return '0';
  const isInt = Math.abs(num - Math.round(num)) < 0.001;
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: isInt ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Format a number cleanly for display inside an input field.
 * Removes floating precision noise.
 * - If useThousandSeparator is false: "29700" or "29700,27"
 * - If useThousandSeparator is true: "29.700" or "29.700,27"
 */
export function formatPriceForInput(
  val: number | string | null | undefined,
  useThousandSeparator: boolean = false
): string {
  const num = typeof val === 'number' ? Math.round(val * 100) / 100 : parseFlexiblePrice(val);
  if (!num || num <= 0) return '';

  const isInt = Math.abs(num - Math.round(num)) < 0.001;

  if (useThousandSeparator) {
    return num.toLocaleString('id-ID', {
      minimumFractionDigits: isInt ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }

  if (isInt) {
    return String(Math.round(num));
  }

  // Decimal with comma (Indonesian format): e.g. "29700,27"
  const fixed = num.toFixed(2);
  return fixed.replace('.', ',');
}

/**
 * Format currency with Indonesian Rupiah and two decimal places (e.g. "29.700,27")
 */
export function formatPrice2Dec(val: number | string | null | undefined): string {
  const num = typeof val === 'number' ? Math.round(val * 100) / 100 : parseFlexiblePrice(val);
  if (!num || num <= 0 || isNaN(num)) return '0,00';
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Clean Indonesian currency display with Rp prefix (e.g. "Rp 29.700,27" or "Rp 29.700")
 */
export function formatIndonesianCurrency(
  val: number | string | null | undefined,
  alwaysShowDecimals: boolean = false
): string {
  const num = typeof val === 'number' ? Math.round(val * 100) / 100 : parseFlexiblePrice(val);
  if (!num || num <= 0) return 'Rp 0';

  const isInt = Math.abs(num - Math.round(num)) < 0.001;

  return `Rp ${num.toLocaleString('id-ID', {
    minimumFractionDigits: alwaysShowDecimals ? 2 : isInt ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
