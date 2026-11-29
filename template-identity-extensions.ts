import records from './structured-template-records.json';
import { partyEntityFields, type PartyType } from './fields';
import { deedAadhaar, deedDate, deedMobile } from './deed-format';

/** Data-only identity clauses. Never infer an Act, proof, classification or fact. */
export const ENTITY_EXTENSION_FIELDS=records.entity;

export function entityExtensionClauses(values: Record<string,string>, side: 'executant'|'claimant'): string[] {
  const active = new Set(partyEntityFields(side, values[side+'PartyType'] as PartyType).map(field=>field.id));
  return Object.entries(ENTITY_EXTENSION_FIELDS).flatMap(([suffix,[label,format]])=>{
    const raw=(values[side+suffix]||'').trim();
    if(!raw || !active.has(side+suffix))return [];
    const value=format==='date'?deedDate(raw):format==='aadhaar'?deedAadhaar(raw):format==='mobile'?deedMobile(raw):raw;
    if(!value)throw Error(`${side}: enter a valid ${label.replace(/[:. ]+$/,'')}.`);
    return [label+value];
  });
}
