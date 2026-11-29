/** Stored dates remain ISO; every date printed in a deed is DD-MM-YYYY. */
export function deedDate(value: string): string {
  if (!value) return '';
  const input = value.trim();
  let year: string, month: string, day: string;
  const iso = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const local = input.match(/^(\d{2})[-/.]?(\d{2})[-/.]?(\d{4})$/);
  if (iso) [, year, month, day] = iso;
  else if (local) [, day, month, year] = local;
  else return '';
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return '';
  return `${day}-${month}-${year}`;
}

/** Accept complete Indian local or ISO source dates without inventing missing parts. */
export function isoDate(value: string): string {
  const local = deedDate(value);
  return local ? local.slice(6) + '-' + local.slice(3, 5) + '-' + local.slice(0, 2) : '';
}

/** Execution alone may deliberately leave the signing day for handwriting. */
export function executionDeedDate(value: string): string {
  const month = value.trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return month && Number(month[1]) > 0 ? `__-${month[2]}-${month[1]}` : deedDate(value);
}

export const MOBILE_NUMBER_ERROR = 'Enter a 10-digit mobile number.';

export function isMobileNumber(value: string): boolean {
  return /^\d{10}$/.test(value.replace(/\s/g, ''));
}

export function groupedIdentityDigits(value: string, groupSize: number): string {
  const digits = value.replace(/\s/g, '');
  if (!/^\d+$/.test(digits)) return value;
  const groups = [];
  for (let index = 0; index < digits.length; index += groupSize) {
    groups.push(digits.slice(index, index + groupSize));
  }
  return groups.join(' ');
}

export function deedMobile(value: string): string {
  return isMobileNumber(value) ? groupedIdentityDigits(value, 5) : '';
}

/** Aadhaar presentation only: preserve malformed/partial values for review. */
export function deedAadhaar(value: string): string {
  const digits = value.replace(/[\s-]/g, '');
  return /^\d{12}$/.test(digits) ? groupedIdentityDigits(digits, 4) : value;
}
