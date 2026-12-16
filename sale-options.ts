import { personalAddress } from './party-address';
import { ageFrom, deedDate, partyRecords, scheduleRecords, linkDocumentRecordsForSchedule, vendeeShareCents, type AppState } from './logic';
import { flatStage } from './flat-options';
import { deedAadhaar, deedMobile, isMobileNumber, MOBILE_NUMBER_ERROR } from './deed-format';
import { partyEntityFields } from './fields';

export const SALE_DOCUMENT_OPTIONS = [
  { id: 'ordinary', label: 'Ordinary Sale' },
  { id: 'gpa', label: 'Sale through GPA' },
  { id: 'agpa', label: 'Sale through AGPA' },
  { id: 'undivided', label: 'Sale with Undivided Share' },
] as const;
export type SaleDocument = typeof SALE_DOCUMENT_OPTIONS[number]['id'];
export type AuthorityDocument = { id: string; name: string; dataUrl: string; size: number };
export type AuthorityPerson = { id: string; role: 'principal' | 'attorney' | 'unknown'; values: Record<string, string>; principalNames: string[]; quote: string; page: number; sourceName: string };
export type AuthorityExtraction = { incomplete?: boolean; id: string; documentIds: string[]; people: AuthorityPerson[]; details: Record<string, string>; notes: string[] };
export type SaleAttorney = { id: string; principalIds: string[]; extractedPersonId?: string; values: Record<string, string>; documents?: AuthorityDocument[] };
export type SaleAuthority = {
  /** Stable mixed principal/attorney display order; absent in older saved deeds. */
  executantOrder?: string[];
  /** Retain attorney uploads when that same person is changed to a principal. */
  personDocuments?: Record<string, AuthorityDocument[]>;
  documentNo: string; bookNumber?: string; documentDate: string; sro: string; sroCode: string; adjustedAmount: string; attorneys: SaleAttorney[]; documents?: AuthorityDocument[]; extractions?: AuthorityExtraction[] };
export const emptySaleAuthority = (): SaleAuthority => ({ documentNo: '', documentDate: '', sro: '', sroCode: '', adjustedAmount: '', attorneys: [] });
export const saleDocumentLabel = (mode: SaleDocument = 'ordinary') => SALE_DOCUMENT_OPTIONS.find(option => option.id === mode)?.label || 'Ordinary Sale';
export const saleDocumentForVariant = (variant = ''): SaleDocument => variant === 'sale-with-undivided-share' ? 'undivided' : variant === 'sale-deed-by-gpa-holder' ? 'gpa' : variant === 'sale-through-existing-agpa' ? 'agpa' : 'ordinary';
export const saleVariant = (mode: SaleDocument) => mode === 'undivided' ? 'sale-with-undivided-share' : mode === 'gpa' ? 'sale-deed-by-gpa-holder' : mode === 'agpa' ? 'sale-through-existing-agpa' : 'outright-absolute-sale-deed';

export function salePropertyErrors(state: AppState): string[] {
  return scheduleRecords(state).flatMap((record, index) => {
    if (!record.category) return [`Schedule ${index + 1}: choose the property type in Deed setup.`];
    const field = record.category === 'Flat' ? 'flatStage' : record.category === 'Residential' ? 'houseStage' : '';
    return field && !flatStage(record.values[field]) ? [`Schedule ${index + 1}: choose Finished or Semi-finished ${field === 'flatStage' ? 'Flat' : 'House'} in Deed setup.`] : [];
  });
}

export function authorityPartyValues(values: Record<string, string>, prefix: 'Principal' | 'Attorney'): Record<string, string> {
  const result: Record<string, string> = {};
  result[prefix === 'Principal' ? 'Executant Gender' : 'Attorney Gender'] = values.Gender || '';
  const suffixes: Record<string, string> = { Name: 'NAME', Age: 'Age', Dob: 'Dob', Occupation: 'Occupation', HNo: 'H.No.', Locality: 'Locality', Village: 'Village', Mandal: 'Mandal', District: 'District', State: 'State', PinCode: 'Pin Code', Aadhaar: 'Adhar Number', Mobile: 'Cell.No.', Pan: 'PAN' };
  for (const [field, tag] of Object.entries(suffixes)) {
    const value = values[field] || '';
    result[`${prefix} ${tag}`] = field === 'Dob' ? deedDate(value) : field === 'Mobile' ? deedMobile(value) : field === 'Aadhaar' ? deedAadhaar(value) : value;
  }
  result[`${prefix} Address`] = personalAddress(values);
  result[`${prefix} Age`] = values.Dob ? ageFrom(values.Dob) : values.Age || '';
  result[`${prefix.toUpperCase()} RELATION NAME`] = [values.Relation, values.RelativeName].filter(Boolean).join(' ');
  return result;
}

export function saleAuthorityErrors(state: AppState): string[] {
  if (state.saleDocument !== 'gpa' && state.saleDocument !== 'agpa') return [];
  const authority = state.saleAuthority || emptySaleAuthority();
  const errors: string[] = [];
  for (const key of ['documentNo', 'documentDate', 'sro', 'sroCode'] as const) if (!authority[key].trim()) errors.push(`Authority ${key === 'documentNo' ? 'document number' : key === 'documentDate' ? 'document date' : key === 'sro' ? 'Sub-Registrar Office' : 'SRO code'} is required.`);
  if (authority.documentDate && !/^\d{4}-\d{2}-\d{2}$/.test(authority.documentDate)) errors.push('Enter a valid authority document date.');
  if (state.saleDocument === 'agpa' && (!authority.adjustedAmount.trim() || !Number.isFinite(Number(authority.adjustedAmount)) || Number(authority.adjustedAmount) < 0)) errors.push('Enter the AGPA adjusted stamp-duty amount (zero is allowed).');
  const principals = partyRecords(state, 'executant').map((record, index) => ({ ...record, id: index ? record.id : state.primaryExecutantId || 'primary' }));
  if (!principals.length) errors.push('Add at least one principal in Executants.');
  const required: Record<string, string> = { Name: 'full name', Relation: 'relation', RelativeName: 'relative’s name', Dob: 'date of birth', Occupation: 'occupation', HNo: 'house number', Village: 'village', Mandal: 'mandal', District: 'district', State: 'state', PinCode: 'PIN code', Aadhaar: 'Aadhaar number' };
  for (const [index, principal] of principals.entries()) {
    const missing = principal.values.executantPartyType === 'Local Bodies'
      ? partyEntityFields('executant', 'Local Bodies').filter(field => !principal.values[field.id]?.trim()).map(field => field.label)
      : Object.entries(required).filter(([key]) => !principal.values['executant' + key]?.trim()).map(([, label]) => label);
    if (missing.length) errors.push(`Principal ${index + 1}: enter ${missing.join(', ')} in Executants.`);
    if (!authority.attorneys.some(attorney => attorney.principalIds.includes(principal.id))) errors.push(`Assign an attorney to principal ${index + 1}.`);
  }
  if (!authority.attorneys.length) errors.push('Add at least one attorney.');
  for (const [index, attorney] of authority.attorneys.entries()) {
    if (attorney.values.Mobile?.trim() && !isMobileNumber(attorney.values.Mobile)) errors.push(`Attorney ${index + 1}: ${MOBILE_NUMBER_ERROR}`);
    const missing = Object.entries(required).filter(([key]) => !attorney.values[key]?.trim()).map(([, label]) => label);
    if (missing.length) errors.push(`Attorney ${index + 1}: enter ${missing.join(', ')}.`);
    if (!attorney.principalIds.length) errors.push(`Attorney ${index + 1}: select the represented principals.`);
    if (attorney.principalIds.some(id => !principals.some(principal => principal.id === id))) errors.push(`Attorney ${index + 1}: reassign the removed principal.`);
  }
  return errors;
}

/** Current transaction shares require the explicit Sale share option. */
export const partySharesEnabled = (state: Pick<AppState, 'deedType' | 'saleDocument'>): boolean => state.deedType !== 'Sale' || state.saleDocument === 'undivided';

/** A single party has no active allocation; retain stored values for later use. */
export const partyShareSideEnabled = (state: AppState, side: 'executant' | 'claimant'): boolean => partySharesEnabled(state) && partyRecords(state, side).length > 1;

/** Historical acquisition facts cannot be inferred from the current transfer. */
export function saleUndividedHistoryErrors(state: AppState): string[] {
  if(state.deedType!=='Sale'||state.saleDocument!=='undivided'||!partyShareSideEnabled(state,'executant'))return [];
  return scheduleRecords(state).flatMap((property,index)=>{
    if(!Object.values(state.vendorSharesBySchedule?.[property.id]||{}).some(value=>vendeeShareCents(value)!==null))return [];
    const complete=linkDocumentRecordsForSchedule(state,property.id).some(record=>['otherOriginalJointPurchasers','originalAcquisitionExtent','historicalVendorShare','historicalVendorShareExtent'].every(key=>!!record.values[key]?.trim()));
    return complete?[]:['Schedule '+(index+1)+': complete Historical Joint Acquisition in Link Deed & Enclosures for the original purchasers, original extent, historical vendor share and historical share extent. Current sale percentages do not establish these historical facts.'];
  });
}
