import type { StructuredReleaseOptions } from './structured-release-options';
import { readZip, writeZip, replaceRunText, validateGiftDeedTemplate, fillGiftDeed, removeSourceTypingStamp, appendRegistrationPlans, type DeedTemplateSource } from './docx';
import { compileStructuredTemplate, renderStructuredTemplate, separateStructuredReview, type StructuredContract } from './structured-template';
import { sha256 } from './template-library-client';
import { mergeValues, rewritesFor, scheduleMergesFor } from './merge';
import { salePropertyErrors } from './sale-options';
import { partyRecords, scheduleRecords, linkDocumentRecordsForSchedule, type AppState } from './logic';
import { housePtinPairsForSources, parsePropertyHousePtinPairs } from './property-house-ptin';
import { titleCasePlaceName } from './place-names';
import { isMobileNumber } from './deed-format';
import { partyEntityFields, type PartyType } from './fields';
import { isEntity } from './party-entities';
import { isMinorParty } from './minor-parties';
import { deedVariantId } from './deed-variant';
export const GIFT_PILOT_SOURCE_HASH = '2a7ac546ac6d1259230f287d9ee873f7e694d1467174e5af0d623c472d665cd8';
export const GIFT_PILOT_VERSION = 'gift-structured-pilot-1';
const paragraph = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const text = (xml:string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const AUTHORITY='\uE300GIFT_PILOT_AUTHORITY\uE301';
const norm = (s:string) => s.replace(/\s+/g,' ').trim().toLowerCase();
/** Frozen generation copy. Gift's dedicated executor retains semantic ownership. */
export async function prepareGiftTemplatePilot(bytes:Uint8Array) {
 const sourceHash=await sha256(bytes);
 if(sourceHash!==GIFT_PILOT_SOURCE_HASH)throw Error('Gift pilot source hash mismatch. Re-review and explicitly version a changed source.');
 const entries=await readZip(bytes),document=entries.find(e=>e.name==='word/document.xml');
 if(!document)throw Error('Gift source missing word/document.xml.');
 let xml=separateStructuredReview(new TextDecoder().decode(document.data)).generation;
 xml=xml.replace('<!--deed-name-case:opening=upper;later=title;other=preserve-->','<!--deed-name-case:opening=entered;later=title;other=preserve-->');
 let section=0;xml=xml.replace(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g,s=>section++===0?s.replace(/(<w:pgMar\b[^>]*w:top=")[^"]+/, '$18208'):s);
 xml=xml.replace(paragraph,p=>replaceRunText(p,/<Execution Date>|<Property State>/g,m=>m[0]==='<Execution Date>'?'<Date>':'<State>'));
 const start='<OPTIONAL PARTY CAPACITY BLOCKS — USE IN PLACE OF THE APPLICABLE OPENING IDENTITY>',end='<END OPTIONAL PARTY CAPACITY BLOCKS>';
 const typed='<IF TYPED BY SELECTED AND NAME AND MOBILE SUPPLIED>',typedEnd='<END OPTIONAL TYPED BY>';
 const floor='<WHOLE PROPERTY FLOOR DETAILS — REPEAT PER FLOOR>',example='<Floor Number>: <Nature of House> <Whole Property Floor Area> square feets. Total: <Plinth Area> square feets.';
 const wall='<OPTIONAL COMPOUND WALL> Compound Wall: <Compound Wall Length> R.Fts.';
 const required=[start,end,typed,typedEnd,floor,example,wall],counts=new Map<string,number>();
 const controls:StructuredContract['controls']={'PILOT CAPACITY CATALOGUE':{kind:'if',condition:'catalogue'},'PILOT END CAPACITY':{kind:'endIf'},'PILOT TYPING CATALOGUE':{kind:'if',condition:'catalogue'},'PILOT END TYPING':{kind:'endIf'}};
 xml=xml.replace(paragraph,p=>{
  const t=text(p).trim();if(required.includes(t))counts.set(t,(counts.get(t)||0)+1);
  const marker=t===start?'<PILOT CAPACITY CATALOGUE>':t===end?'<PILOT END CAPACITY>':t===typed?'<PILOT TYPING CATALOGUE>':t===typedEnd?'<PILOT END TYPING>':'';
  if(marker)return replaceRunText(p,/^[\s\S]+$/,()=>marker);
  if([floor,example,wall,'<OPTIONAL PLAN ATTACHMENTS — ONE PER APPLICABLE SCHEDULE>'].includes(t)||/^\[PROPERTY SCHEDULE: [^\]]+\]$/.test(t))return '';
  if(t==='SIGNATURE OF THE DONOR.SIGNATURE OF THE DONEE.')return replaceRunText(p,/^[\s\S]+$/,()=> 'SIGN/S OF THE DONOR/S. SIGN/S OF THE DONEE/S.');
  if(/^Nala Order:/i.test(t))p=replaceRunText(p,/<Nala Order Date>/g,()=>'<Link Doct.Date>');
  if(/^Property Tax:/i.test(t))p=replaceRunText(p,/<Property Tax Receipt Date>/g,()=>'<Link Doct.Date>');
  if(/^Tax\/Assessment & Identification Particulars:/i.test(t))p=replaceRunText(p,/ bearing H\.No\.<Subject House No\.>/g,()=> '');
  p=replaceRunText(p,/,?\s*Within the jurisdictional limits of the Competent Local Authority,\s*<Village>,?/g,()=>AUTHORITY);
  p=replaceRunText(p,/<Near \/ Adjacent> H\.No\.<Near H\.No\.> of/g,()=> 'at');
  return replaceRunText(p,/<Whole Property Floor Details>|<Floor Number>|<Whole Property Floor Area>|<Subject House No\.>|<Pin Code>,,/g,m=>({
   '<Whole Property Floor Details>':'Ground Floor: <Nature of House> <Plinth Area> square feets First Floor: <Nature of House> <Plinth Area> square feets',
   '<Floor Number>':'Ground Floor','<Whole Property Floor Area>':'<Plinth Area>','<Subject House No.>':'<Bearing H.No.>','<Pin Code>,,':'<Pin Code>,',
  }[m[0]]!));
 });
 for(const marker of required)if(counts.get(marker)!==1)throw Error('Gift pilot boundary missing/duplicated: '+marker);
  // Alias every legacy slot explicitly to a literal presentation value. The
  // structured engine handles declared catalogue conditions; the legacy Gift
  // executor subsequently resolves slots with its own isolated record contexts.
  const fields: StructuredContract['fields'] = { 'PILOT PRINT CATALOGUE': { scope: 'transaction', key: 'printCatalogue' } };
  const values: Record<string, string> = { printCatalogue: '' };
  const retained = new Set<string>();
  let slot = 0;
  xml = xml.replace(paragraph, p => replaceRunText(p, /<([^<>]+)>/g, m => {
    if (Object.hasOwn(controls, m[1])) return m[0];
    const key = 'slot' + slot++;
    // Scope is deliberately the bridge's literal slot, not saved party data.
    retained.add(m[1]);
    fields[key] = { scope: 'transaction', key };
    values[key] = m[0];
    return '<' + key + '>';
  }));
  const program = compileStructuredTemplate(xml, { version: 1, fields, controls, conditions: { catalogue: { present: 'PILOT PRINT CATALOGUE' } } });
  xml = renderStructuredTemplate(program, { transaction: { id: 'gift-source', values } });
  // Highlights/shading in this frozen source mark review additions only.
  xml = xml.replace(/<w:highlight\b[^>]*\/>/g, '').replace(/<w:shd\b[^>]*\/>/g, '');
  document.data = new TextEncoder().encode(xml);
  const adapted = await writeZip(entries);
 const validation=await validateGiftDeedTemplate(adapted);
 if(!validation.valid)throw Error('Gift pilot contract rejected: '+validation.errors.join(' '));
 const adaptedHash=await sha256(adapted);
 const source:DeedTemplateSource={kind:'custom',name:GIFT_PILOT_VERSION,hash:adaptedHash,bytes:adapted,validation};
 return {source,audit:{sourceHash,adaptedHash,retainedBindings:[...retained].sort(),removedRegions:['review appendix','capacity catalogue','floor and wall instructions','property review labels','plan and typing catalogue']}};
}
/** Candidate-only entry point: no defaults, saved data, publication or UI writes. */
export async function renderGiftTemplatePilot(bytes: Uint8Array, state: AppState, attachments: StructuredReleaseOptions & { plans?: { schedule: number; png: Uint8Array }[]; typingStamp?: { name: string; mobile: string; place?: string } } = {}) {
  if(JSON.stringify(state).includes(AUTHORITY))throw Error('Gift: entered value contains a reserved template marker.');
  const giftVariant = deedVariantId('gift', state.draft);
  if (state.deedType !== 'Gift' || giftVariant === 'municipal-gift') throw Error('The Gift pilot accepts regular Gift drafts only.');
  if (!giftVariant || !['family-gift','non-family-gift','gift-to-trust-or-charity'].includes(giftVariant)) throw Error('Choose a regular Gift category.');
  const unique = (label: string, records: { id: string }[]) => {
    const ids = new Set<string>();
    for (const record of records) {
      if (!record.id || ids.has(record.id)) throw Error('Missing/duplicate ' + label + ' record ID.');
      ids.add(record.id);
    }
  };
  for (const side of ['executant', 'claimant'] as const) { unique(side, partyRecords(state, side)); unique(side+' saved identity', [{id:(side==='executant'?state.primaryExecutantId:state.primaryClaimantId)||'primary'}, ...(side==='executant'?state.additionalExecutants:state.additionalClaimants)]); }
  unique('property', scheduleRecords(state));
  // Sale authority is inactive in regular Gift and is retained without interpretation.
  unique('payment', state.payments);
  for (const property of scheduleRecords(state)) {
    unique('title for ' + property.id, linkDocumentRecordsForSchedule(state, property.id));
    unique('structure for ' + property.id, state.structureDetailsBySchedule?.[property.id]?.rows || []);
  }
  for(const [index,record] of [{id:state.primaryExecutantId||'primary',values:state.form},...state.additionalExecutants].entries()) {
    if(isEntity(record.values,'executant'))continue;
    const guardian=(record.values.executantPartyType||'').startsWith('Guardian');
    const unsupported=isMinorParty(record.values,'executant')?['GuardianOccupation','GuardianPan']:guardian?['WardGender','WardRelation','WardRelativeName','WardOccupation','WardAadhaar','WardPan','WardMobile','WardHNo','WardLocality','WardVillage','WardMandal','WardDistrict','WardState','WardPinCode']:[];
    const missing=unsupported.filter(key=>record.values['executant'+key]?.trim());
    if(missing.length && !attachments.completeIdentityFields)throw Error(`Gift executant ${index+1}: the reviewed template executor has no supported binding for ${missing.join(', ')}. Add reviewed source bindings before generating; saved details are retained.`);
  }
  const unsupportedEntityFields=['EntityMobile','EntityEmail','EntityAadhaar','EntityTin','EntityTan','EntityIdProof','EntityIdProofNo','EntityForm9798','EntityLandmark','FirmSubtype','CompanyClassification','SocietyClassification','SocietyTenureFrom','SocietyTenureTo','SocietyRegistrationYear','SocietyNoc','OtherEntityKind'];
  for(const side of ['executant','claimant'] as const)for(const [index,record] of partyRecords(state,side).entries()) {
    if(!isEntity(record.values,side))continue;
    const active=partyEntityFields(side,record.values[side+'PartyType'] as PartyType);
    const missing=active.filter(field=>unsupportedEntityFields.some(suffix=>field.id===side+suffix)&&record.values[field.id]?.trim());
    if(missing.length && !attachments.completeIdentityFields)throw Error(`Gift ${side} ${index+1}: the reviewed template has no supported binding for ${missing.map(field=>field.label).join(', ')}. Add reviewed source bindings before generating; saved details are retained.`);
    const id=(index===0?(side==='executant'?state.primaryExecutantId:state.primaryClaimantId)||'primary':record.id);
    const people=state.partyPeopleByParty?.[side+'|'+id];
    if(people){unique(side+' representatives '+id,people.representatives||[]);unique(side+' members '+id,people.members||[]);}
  }
  const errors = [...salePropertyErrors(state)];
  if (attachments.typingStamp && (!attachments.typingStamp.name.trim() || !isMobileNumber(attachments.typingStamp.mobile))) errors.push('Enter the name and a 10-digit mobile number for the Typed By stamp.');
  if (errors.length) throw Error(errors.join(' '));
  const { source, audit } = await prepareGiftTemplatePilot(bytes);
  const values = mergeValues(state), schedules = scheduleMergesFor(state);
  values['Gift Variant']=giftVariant;
  const placeName = (value: string | undefined, label: string) => value?.trim().replace(new RegExp('(?:\\s+' + label + ')+$', 'i'), '') || '';
  for (const schedule of schedules) for (const record of [schedule.values, schedule.titleValues].filter(Boolean) as Record<string,string>[]) {
    record.Village = placeName(record.Village, 'Village');
    record.Mandal = placeName(record.Mandal, 'Mandal');
  }
  for(const [index,schedule] of schedules.entries()){
    const property=scheduleRecords(state)[index];
    const pairs=parsePropertyHousePtinPairs(housePtinPairsForSources({...property.values,category:property.category},linkDocumentRecordsForSchedule(state,property.id)));
    if(pairs?.some(row=>row.houseNo&&!row.ptin)&&schedule.titleValues) {
      const identification=pairs.filter(row=>row.ptin||row.houseNo).map((row,i)=>row.ptin?`${i?'under Assessment No.':''}${row.ptin}${row.houseNo?' bearing H.No.'+row.houseNo:''}`:`${i?'separately identified by ':''}bearing H.No.${row.houseNo}`).join('; ');
      schedule.titleValues['Partial House Identification']=pairs.filter(row=>row.ptin||row.houseNo).map(row=>row.ptin?'under Assessment No.'+row.ptin+(row.houseNo?' bearing H.No.'+row.houseNo:''):'bearing H.No.'+row.houseNo).join('; ');
      schedule.titleValues['P.T.I.No.']=identification;
    }
  }
  if (!schedules.length) throw Error('Gift pilot requires a property.');
  if (values['Minor Representation Complete'] === 'false') throw Error(values['Minor Representation Errors'] || 'Complete minor representation details.');
  const rewrites = rewritesFor(state);
  for (const record of [values, ...rewrites.flatMap(rewrite => rewrite.records || [])]) {
    for (const key of Object.keys(record)) {
      const component = /^(?:Executant|Claimant|Principal|Attorney) (Village|Mandal)$/i.exec(key);
      if (component) record[key] = placeName(record[key], component[1]);
    }
  }
  const result = await fillGiftDeed(values, rewrites, schedules, source);
  if (result.unmapped.length) throw Error('Unresolved Gift pilot fields: ' + result.unmapped.join(', '));
  const output = await readZip(new Uint8Array(await result.blob.arrayBuffer()));
  const doc = output.find(e => e.name === 'word/document.xml')!;
  let authority=0;
  let outputXml=removeSourceTypingStamp(new TextDecoder().decode(doc.data));
  outputXml=outputXml.replace(paragraph,p=>replaceRunText(p,new RegExp(AUTHORITY,'g'),()=>{
    const schedule=scheduleRecords(state)[authority++];
    if(!schedule)throw Error('Gift jurisdiction binding count mismatch.');
    const place=titleCasePlaceName(schedule.values.village||'');
    const office=titleCasePlaceName(schedule.values.localAuthorityType||'');
    return place&&office?', Within the jurisdictional limits of the '+office+', '+place+',':'';
  }));
  if(authority!==schedules.length)throw Error('Gift jurisdiction binding count mismatch.');
  doc.data = new TextEncoder().encode(outputXml);
  result.blob = new Blob([await writeZip(output) as any], { type: result.blob.type });
  result.blob = await appendRegistrationPlans(result.blob, attachments.plans || [], attachments.typingStamp);
  return { result, audit, candidateVersion: GIFT_PILOT_VERSION, defaultsActivated: false as const };
}
