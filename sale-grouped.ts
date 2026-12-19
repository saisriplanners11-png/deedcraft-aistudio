import { claimantRepresentationForOutput, minorClaimantValues } from './minor-parties';
import type { AppState } from './logic';
import { partyRecords, scheduleRecords, linkDocumentRecordsForSchedule, type ValueRecord } from './logic';
import { titleAmendmentKind } from './title-amendments';
import { moneyPaise, formatDeedAmount } from './deed-money';
import { partitionScheduleLetter } from './partition';
export interface SaleGroup { id: string; sellerIds: string[]; parts: { propertyId: string; buyerIds: string[]; value: string }[] }
export const isSaleTitleRecord = (record: ValueRecord) => !titleAmendmentKind(record.values) && (!record.values.linkOption || record.values.linkOption === 'linkDoc') && !!record.values.linkDocNo;
export function saleTitleChoices(state: AppState) {
 const records = new Map<string, ValueRecord>();
 for (const property of scheduleRecords(state)) for (const record of linkDocumentRecordsForSchedule(state, property.id)) if (isSaleTitleRecord(record)) records.set(record.id, record);
 return [...records.values()];
}
/** Shared references change the rendered copy only; each property's saved cards remain intact. */
export function withSaleSharedTitles(state: AppState): AppState {
 const choices = saleTitleChoices(state), scoped = { ...state.linkRecordsBySchedule };
 for (const property of scheduleRecords(state)) {
  const id = state.saleSharedTitleIds?.[property.id];
  if (!id) continue;
  const record = choices.find(r => r.id === id);
  if (!record) throw Error(`Property ${scheduleRecords(state).findIndex(p => p.id === property.id) + 1}: shared title document is missing or changed. Select it again.`);
  scoped[property.id] = [...linkDocumentRecordsForSchedule(state, property.id).filter(r => !isSaleTitleRecord(r)), record];
 }
 return { ...state, linkRecordsBySchedule: scoped };
}
export const salePeople = (state: AppState, side: 'executant' | 'claimant') => side === 'claimant' ? claimantRepresentationForOutput(state).recipients.map(p=>({...p,docNames:[],values:minorClaimantValues(p.values)})) : partyRecords(state, side).map((p,i) => ({...p, id: i ? p.id : (side === 'executant' ? state.primaryExecutantId : state.primaryClaimantId) || 'primary'}));
export const paiseText = (n: bigint) => `${n / 100n}.${String(n % 100n).padStart(2,'0')}`;
export function saleGroupTotals(groups: SaleGroup[]) {
  const totals = groups.map(g => g.parts.reduce<bigint | null>((sum,p) => {const n=moneyPaise(p.value);return sum === null || n === null ? null : sum+n;},0n));
  return { totals, total: totals.some(n=>n===null) ? null : totals.reduce<bigint>((s,n)=>s+n!,0n) };
}
export function saleGroupErrors(state: AppState): string[] {
  const groups=state.saleGroups || [], properties=scheduleRecords(state), sellers=salePeople(state,'executant'),buyers=salePeople(state,'claimant');
  const errors:string[]=[]; const seen=new Set<string>(); const groupIds=new Set<string>();
  if(!groups.length)errors.push('Add a vendor schedule.');
  for(const [i,g] of groups.entries()){
    const label=`Schedule ${partitionScheduleLetter(i)}`;
    if(!g.id || groupIds.has(g.id))errors.push(`${label}: duplicate or missing schedule ID.`);groupIds.add(g.id);
    if(!g.sellerIds.length || new Set(g.sellerIds).size!==g.sellerIds.length || g.sellerIds.some(id=>!sellers.some(p=>p.id===id)))errors.push(`${label}: select current vendor(s).`);
    if(!g.parts.length)errors.push(`${label}: add a property part.`);
    for(const [j,p] of g.parts.entries()){
      if(seen.has(p.propertyId)||!properties.some(r=>r.id===p.propertyId))errors.push(`${label}, Part ${j+1}: property missing or assigned twice.`); seen.add(p.propertyId);
      if(!p.buyerIds.length || new Set(p.buyerIds).size!==p.buyerIds.length || p.buyerIds.some(id=>!buyers.some(b=>b.id===id)))errors.push(`${label}, Part ${j+1}: select current vendee(s).`);
      const n=moneyPaise(p.value);if(n===null || n<=0n)errors.push(`${label}, Part ${j+1}: enter a positive sale value.`);
    }
  }
  if(properties.some(p=>!seen.has(p.id)))errors.push('Assign every property to one vendor schedule.');
  if(sellers.some(p=>!groups.some(g=>g.sellerIds.includes(p.id))))errors.push('Assign every current vendor to a vendor schedule.');
  if(buyers.some(p=>!groups.some(g=>g.parts.some(part=>part.buyerIds.includes(p.id)))))errors.push('Assign every current vendee to at least one property part.');
  return errors;
}
export const groupAmount = (n: bigint | null) => n===null?'Value pending':'₹'+formatDeedAmount(paiseText(n));

/** Move an existing part without losing its value or Vendee assignments. */
export function assignSaleProperty(groups: SaleGroup[], propertyId: string, scheduleId: string): SaleGroup[] {
  if (scheduleId && !groups.some(group => group.id === scheduleId)) return groups;
  const existing = groups.flatMap(group => group.parts).find(part => part.propertyId === propertyId);
  return groups.map(group => ({ ...group, parts: [
    ...group.parts.filter(part => part.propertyId !== propertyId),
    ...(group.id === scheduleId ? [existing || { propertyId, buyerIds: [], value: '' }] : []),
  ] }));
}
