import type { Field } from './fields';

const PLACE_NAME_FIELDS = new Set([
  'locality', 'village', 'mandal', 'sro', 'linkSro',
  'rectificationDeedSro', 'supplementalDeedSro',
  'developmentSro', 'supplementalSro', 'previousLinkSro', 'earlierLinkSro',
  'localBodyName', 'permissionAuthorityName',
]);

const ACRONYMS = new Set(['AP', 'GHMC', 'GP', 'HMDA', 'MRO', 'NH', 'PIN', 'SRO', 'TS', 'ULB']);

/** Normalize only the requested property/place labels; source quotes stay untouched. */
export function titleCasePlaceName(value: string, preserveSpacing = false): string {
  const text = preserveSpacing ? value : value.trim().replace(/\s+/g, ' ');
  return text.replace(/[\p{L}\p{M}]+/gu, word => {
    const upper = word.toLocaleUpperCase('en-IN');
    if (ACRONYMS.has(upper)) return upper;
    return word.toLocaleLowerCase('en-IN').replace(/^\p{L}/u, first => first.toLocaleUpperCase('en-IN'));
  });
}

/** Format manual text entry without rewriting untouched draft or source values. */
export function formatManualDeedText(field: Pick<Field, 'id' | 'label' | 'type' | 'allowCustom' | 'options'>, value: string): string {
  if (field.type && field.type !== 'text' && field.type !== 'textarea' &&
    !(field.type === 'select' && field.allowCustom)) return value;
  if (/^(?:dimension|historicalVendorShare$)/i.test(field.id) ||
    /(?:Nos?|Number|Code|Count|Extent|Percentage|Area|Amount|Age|Date|Aadhaar|Mobile|Phone|Pan|Tin|Tan|Cin|Din|Email|Value)$/.test(field.id) ||
    /^(?:age|aadhaar|mobile|phone|pan|email)$/i.test(field.id) ||
    /\b(?:no\.|no\(s\)\.?|ref\.)(?=\s|$)|\b(?:numbers?|codes?|reference|quotation|quoted|pan|ptin|email)\b|₹/i.test(field.label) ||
    /^(?:(?:executant|claimant|person)?(?:Name|RelativeName|GuardianName|GuardianRelativeName|WardName|WardRelativeName))$/i.test(field.id)) return value;

  return field.options?.find(option => option.toLowerCase() === value.toLowerCase()) ?? titleCasePlaceName(value, true);
}

export function isPropertyPlaceNameField(field: string): boolean {
  return PLACE_NAME_FIELDS.has(field);
}

/** Spaced title case for names outside the opening identity text. */
export const formatDeedPartyName = (value: string): string =>
  titleCasePlaceName(value, true).replace(/\bAnd\b/g, 'and');

export function normalizePropertyPlaceName(field: string, value: string, preserveSpacing = false): string {
  return isPropertyPlaceNameField(field) ? titleCasePlaceName(value, preserveSpacing) : value;
}
