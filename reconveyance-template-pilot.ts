import type { StructuredReleaseOptions } from './structured-release-options';
import { loadTemplate } from './template';
import { isBankReconveyance, reconveyanceRecords, repaymentFor } from './reconveyance';
import { companyOpening } from './reconveyance-pilot-company';
import { readZip, writeZip, ensureStampPaperSpace, replaceRunText, validateReconveyanceTemplate, fillReconveyanceDeed, removeSourceTypingStamp, appendRegistrationPlans, type DeedTemplateSource } from './docx';
import { compileStructuredTemplate, renderStructuredTemplate, separateStructuredReview, type StructuredContract } from './structured-template';
import { sha256 } from './template-library-client';
import { mergeValues, rewritesFor, scheduleMergesFor } from './merge';
import { salePropertyErrors } from './sale-options';
import { partyRecords, scheduleRecords, linkDocumentRecordsForSchedule, type AppState } from './logic';
import { titleCasePlaceName } from './place-names';
import { isMobileNumber } from './deed-format';
import { partyEntityFields, type PartyType } from './fields';
import { isEntity } from './party-entities';
import { isMinorParty } from './minor-parties';
export const RECONVEYANCE_PILOT_SOURCE_HASHES = {bank:'bd2968c18adc06865b46739934ced28881c370d9ab42e979c5002042ce2ce7f2',person:'55d3221818cff2ed4567a4589b62b8b4f494a42cc1b4d87832e8cdf138eab91a'};
export const RECONVEYANCE_PILOT_VERSION = 'reconveyance-structured-pilot-1';
const paragraph = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const text = (xml:string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const BANK_OPENING='\uE300RECONVEYANCE_BANK_OPENING\uE301';
const AUTHORITY='\uE300RECONVEYANCE_PILOT_AUTHORITY\uE301';
const norm = (s:string) => s.replace(/\s+/g,' ').trim().toLowerCase();
/** Frozen generation copy. Gift's dedicated executor retains semantic ownership. */
export async function prepareReconveyanceTemplatePilot(bytes:Uint8Array) {
 const sourceHash=await sha256(bytes);
 const bank=sourceHash===RECONVEYANCE_PILOT_SOURCE_HASHES.bank;
 if(!bank&&sourceHash!==RECONVEYANCE_PILOT_SOURCE_HASHES.person)throw Error('Reconveyance pilot source hash mismatch. Re-review and explicitly version a changed source.');
 const entries=await readZip(bytes),document=entries.find(e=>e.name==='word/document.xml');
 if(!document)throw Error('Reconveyance source missing word/document.xml.');
 let xml=separateStructuredReview(new TextDecoder().decode(document.data)).generation;
 xml=xml.replace('<!--deed-name-case:opening=upper;later=title;other=preserve-->','<!--deed-name-case:opening=entered;later=title;other=preserve-->');
 let section=0;xml=xml.replace(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g,s=>section++===0?s.replace(/(<w:pgMar\b[^>]*w:top=")[^"]+/, '$18208'):s);
 xml=xml.replace(paragraph,p=>replaceRunText(p,/<Execution Date>|<Property State>/g,m=>m[0]==='<Execution Date>'?'<Date>':'<State>'));
 const start=bank?'<OPTIONAL RELEASEE CAPACITY BLOCKS - APPLY AFTER THE SELECTED RELEASOR OPENING>':'<OPTIONAL PARTY CAPACITY BLOCKS — USE IN PLACE OF THE APPLICABLE OPENING IDENTITY>',end='<END OPTIONAL PARTY CAPACITY BLOCKS>';
 const typed='<IF TYPED BY SELECTED AND NAME AND MOBILE SUPPLIED>',typedEnd='<END OPTIONAL TYPED BY>';
 const required=[start,end,typed,typedEnd],counts=new Map<string,number>();
 const controls:StructuredContract['controls']={'PILOT CAPACITY CATALOGUE':{kind:'if',condition:'catalogue'},'PILOT END CAPACITY':{kind:'endIf'},'PILOT TYPING CATALOGUE':{kind:'if',condition:'catalogue'},'PILOT END TYPING':{kind:'endIf'}};
 const legacyBytes=await loadTemplate('reconveyance-deed-v1');
 if(await sha256(legacyBytes)!=='313d04bd3de1eb11949e6c9e3721ae5073250c43ea969330168b8801a98ba62b')throw Error('Reconveyance retained routing scaffold hash mismatch.');
 const legacyEntries=await readZip(legacyBytes);
 const legacy=new TextDecoder().decode(legacyEntries.find(e=>e.name==='word/document.xml')!.data);
 const legacyBank=(legacy.match(paragraph)||[]).find(p=>text(p).startsWith('<BANK NAME>'))!;
 const legacyPersonMarker=(legacy.match(paragraph)||[]).find(p=>text(p).trim()==='<IF PERSON TO PERSON>')!;
 const bankMarker=replaceRunText(legacyPersonMarker,/<IF PERSON TO PERSON>/g,()=>'<IF BANK TO PERSON>');
 let company=false;
 xml=xml.replace(paragraph,p=>{
  const t=text(p).trim();if(required.includes(t))counts.set(t,(counts.get(t)||0)+1);
  if(t==='<IF COMPANY RELEASOR - USE THIS OPENING IN PLACE OF THE SIMPLE BANK OPENING>'){company=true;return '';}
  if(company){if(t==='<END COMPANY RELEASOR OPENING>')company=false;return '';}
  if(t==='<ALTERNATIVE SIMPLE BANK OPENING - USE ONLY WHEN THIS OPENING IS SELECTED>'||t==='<END ALTERNATIVE SIMPLE BANK OPENING>')return '';
  const marker=t===start?'<PILOT CAPACITY CATALOGUE>':t===end?'<PILOT END CAPACITY>':t===typed?'<PILOT TYPING CATALOGUE>':t===typedEnd?'<PILOT END TYPING>':'';
  if(marker)return replaceRunText(p,/^[\s\S]+$/,()=>marker);
  if(/^<WHOLE PROPERTY FLOOR DETAILS|^<Floor Number>:|^<OPTIONAL COMPOUND WALL>|^<OPTIONAL PLAN ATTACHMENTS/.test(t)||/^\[PROPERTY SCHEDULE: [^\]]+\]$/.test(t))return '';
  if(bank&&t.startsWith('<BANK NAME>'))return replaceRunText(legacyBank,/<BANK NAME>/g,()=>BANK_OPENING+'<BANK NAME>');
  p=replaceRunText(p,/<Whole Property Floor Details>/g,()=> 'Ground Floor: <Nature of House> <Plinth Area> square feets First Floor: <Nature of House> <Plinth Area> square feets');
  p=replaceRunText(p,/,?\s*Within the jurisdictional limits of the Competent Local Authority,\s*<Village>,?/g,()=>AUTHORITY);
  p=replaceRunText(p,/<Pin Code>,,/g,()=>'<Pin Code>,');
  // Historical demolished/part schedules call their subject house Near H.No.
  if(/dismantled house|bearing H.No.<Bearing H.No.> \(PART\)/i.test(t))p=replaceRunText(p,/<Bearing H\.No\.>/g,()=>'<Near H.No.>');
  return replaceRunText(p,/<Near \/ Adjacent>/g,()=> 'near/adjacent');
 });
 // The dedicated validator expects both routing markers in a person source.
 // This inactive bank scaffold is from retained approved v1, never selected here.
 if(!bank)xml=xml.replace('<w:body>','<w:body>'+bankMarker+legacyBank+legacyPersonMarker);
 // Bank source owns a two-line choice heading. Person source owns a fixed title;
 // its equivalent mortgage choice binding is retained in the generation copy.
 if(!bank)xml=xml.replace(paragraph,p=>text(p).trim()==='DEED OF RECONVEYANCE OF MORTGAGE DEED'?replaceRunText(p,/MORTGAGE DEED/g,()=>'<DEPOSITE OF TITLE DEED/MORTGAGE DEED>'):p);
 // Total Amount is required by repayments; the source value row's equivalent
 // market-value alias is needed by the existing strict validator.
 xml=xml.replace(paragraph,p=>text(p).startsWith('Value of Rs.')?replaceRunText(p,/<Total Amount>/g,()=>'<Market of Value Rs./->'):p);
 for(const marker of required)if(counts.get(marker)!==1)throw Error('Reconveyance pilot boundary missing/duplicated: '+marker);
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
 const validation=await validateReconveyanceTemplate(adapted);
 if(!validation.valid)throw Error('Reconveyance pilot contract rejected: '+validation.errors.join(' '));
 const adaptedHash=await sha256(adapted);
 const source:DeedTemplateSource={kind:'custom',name:RECONVEYANCE_PILOT_VERSION,hash:adaptedHash,bytes:adapted,validation};
 return {source,bank,audit:{sourceHash,adaptedHash,scaffoldHash:'313d04bd3de1eb11949e6c9e3721ae5073250c43ea969330168b8801a98ba62b',retainedBindings:[...retained].sort(),removedRegions:['review appendix','capacity catalogue','company review controls (source-owned company executor)','floor/wall review instructions','property review labels','plan and typing catalogue']}};
}
/** Candidate-only entry point: no defaults, saved data, publication or UI writes. */
export async function renderReconveyanceTemplatePilot(bytes: Uint8Array, state: AppState, attachments: StructuredReleaseOptions & { plans?: { schedule: number; png: Uint8Array }[]; typingStamp?: { name: string; mobile: string; place?: string } } = {}) {
  if([AUTHORITY,BANK_OPENING].some(marker=>JSON.stringify(state).includes(marker)))throw Error('Reconveyance: entered value contains a reserved template marker.');
  if(state.deedType!=='Deed Of Reconvayance')throw Error('The Reconveyance pilot accepts Reconveyance only.');
  if(!['TITLE DEED','MORTGAGE DEED (PERSON TO PERSON and bank to person)'].includes(state.draft))throw Error('Choose a supported Reconveyance draft.');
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
    if(missing.length && !attachments.completeIdentityFields)throw Error(`Reconveyance executant ${index+1}: the reviewed template executor has no supported binding for ${missing.join(', ')}. Add reviewed source bindings before generating; saved details are retained.`);
  }
  const unsupportedEntityFields=['EntityMobile','EntityEmail','EntityAadhaar','EntityTin','EntityTan','EntityIdProof','EntityIdProofNo','EntityForm9798','EntityLandmark','FirmSubtype','CompanyClassification','SocietyClassification','SocietyTenureFrom','SocietyTenureTo','SocietyRegistrationYear','SocietyNoc','OtherEntityKind'];
  for(const side of ['executant','claimant'] as const)for(const [index,record] of partyRecords(state,side).entries()) {
    if(!isEntity(record.values,side))continue;
    const active=partyEntityFields(side,record.values[side+'PartyType'] as PartyType);
    const missing=active.filter(field=> !(isBankReconveyance(state)&&side==='executant'&&record.values.executantPartyType==='Company') &&unsupportedEntityFields.some(suffix=>field.id===side+suffix)&&record.values[field.id]?.trim());
    if(missing.length && !attachments.completeIdentityFields)throw Error(`Reconveyance ${side} ${index+1}: the reviewed template has no supported binding for ${missing.map(field=>field.label).join(', ')}. Add reviewed source bindings before generating; saved details are retained.`);
    const id=(index===0?(side==='executant'?state.primaryExecutantId:state.primaryClaimantId)||'primary':record.id);
    const people=state.partyPeopleByParty?.[side+'|'+id];
    if(people){unique(side+' representatives '+id,people.representatives||[]);unique(side+' members '+id,people.members||[]);}
  }
  unique('mortgage',reconveyanceRecords(state));
  const errors = [...salePropertyErrors(state),...repaymentFor(state).errors];
  if (attachments.typingStamp && (!attachments.typingStamp.name.trim() || !isMobileNumber(attachments.typingStamp.mobile))) errors.push('Enter the name and a 10-digit mobile number for the Typed By stamp.');
  if (errors.length) throw Error(errors.join(' '));
  const { source, audit, bank } = await prepareReconveyanceTemplatePilot(bytes);
  if(bank!==isBankReconveyance(state))throw Error('Reconveyance source does not match the selected bank/person opening.');
  const values = mergeValues(state), schedules = scheduleMergesFor(state);
  const companySelected=bank&&state.form.executantPartyType==='Company';
  if(bank){
    const people=state.partyPeopleByParty?.['executant|'+(state.primaryExecutantId||'primary')]?.representatives.filter(p=>p.name.trim())||[];
    values['BANK NAME'] ||= state.form.executantEntityName||'';
    values.Branch ||= state.form.executantEntityBranchOffice||'';
    values.Designation ||= state.form.executantSignatoryDesignation||(people.length===1?people[0].designation:'');
    // The legacy bridge requires these simple-bank slots; company source makes
    // them optional. Reserved transient values never enter the company output.
    if(companySelected){values.Branch ||= BANK_OPENING;values.Designation ||= BANK_OPENING;}
  }
  if(bank&&state.additionalExecutants.length && !(attachments.completeIdentityFields&&companySelected&&state.additionalExecutants.every(record=>record.values.executantPartyType==='Company')))throw Error('Multiple bank releasors require a Company identity for each organization.');
  const placeName = (value: string | undefined, label: string) => value?.trim().replace(new RegExp('(?:\\s+' + label + ')+$', 'i'), '') || '';
  for (const schedule of schedules) for (const record of [schedule.values, schedule.titleValues].filter(Boolean) as Record<string,string>[]) {
    record.Village = placeName(record.Village, 'Village');
    record.Mandal = placeName(record.Mandal, 'Mandal');
  }
  if (!schedules.length) throw Error('Reconveyance pilot requires a property.');
  if (values['Minor Representation Complete'] === 'false') throw Error(values['Minor Representation Errors'] || 'Complete minor representation details.');
  const rewrites = rewritesFor(state);
  for (const record of [values, ...rewrites.flatMap(rewrite => rewrite.records || [])]) {
    for (const key of Object.keys(record)) {
      const component = /^(?:Executant|Claimant|Principal|Attorney) (Village|Mandal)$/i.exec(key);
      if (component) record[key] = placeName(record[key], component[1]);
    }
  }
  const company=bank&&state.form.executantPartyType==='Company'?(await Promise.all([{id:state.primaryExecutantId||'primary',values:state.form},...state.additionalExecutants].map(record=>companyOpening(bytes,{...state,primaryExecutantId:record.id,form:{...state.form,...record.values},additionalExecutants:[]})))).join(''):'';
  const result = await fillReconveyanceDeed(company?{...values,'Stamp Paper Margin':'None','Stamp Paper Count':'1'}:values, company?rewrites.filter(r=>r.partyRole!=='executant'):rewrites, schedules, source);
  if (result.unmapped.length) throw Error('Unresolved Reconveyance pilot fields: ' + result.unmapped.join(', '));
  const output = await readZip(new Uint8Array(await result.blob.arrayBuffer()));
  const doc = output.find(e => e.name === 'word/document.xml')!;
  let authority=0;
  let outputXml=removeSourceTypingStamp(new TextDecoder().decode(doc.data));
  let propertyIndex=0;outputXml=outputXml.replace(paragraph,p=>{if(!/^All that/i.test(text(p).trim()))return p;const schedule=scheduleRecords(state)[propertyIndex++];const relation=schedule.values.nearAdjacent?.toLowerCase();return replaceRunText(p,/near\/adjacent H\.No\./gi,()=>['near','adjacent'].includes(relation||'')?relation+' H.No.':'near/adjacent H.No.');});
  if(company){let count=0;outputXml=outputXml.replace(paragraph,p=>text(p).includes(BANK_OPENING)?(count++,company):p);if(count!==1)throw Error('Company opening replacement count mismatch.');}
  if(!company)outputXml=outputXml.replaceAll(BANK_OPENING,'');
  outputXml=outputXml.replace(paragraph,p=>replaceRunText(p,new RegExp(AUTHORITY,'g'),()=>{
    const schedule=scheduleRecords(state)[authority++];
    if(!schedule)throw Error('Reconveyance jurisdiction binding count mismatch.');
    const place=titleCasePlaceName(schedule.values.village||'');
    const office=titleCasePlaceName(schedule.values.localAuthorityType||'');
    return place&&office?', Within the jurisdictional limits of the '+office+', '+place+',':'';
  }));
  if(authority!==schedules.length)throw Error('Reconveyance jurisdiction binding count mismatch.');
  if(company)outputXml=ensureStampPaperSpace(outputXml,values['Stamp Paper Margin'],values['Stamp Paper Count']);
  doc.data = new TextEncoder().encode(outputXml);
  result.blob = new Blob([await writeZip(output) as any], { type: result.blob.type });
  result.blob = await appendRegistrationPlans(result.blob, attachments.plans || [], attachments.typingStamp);
  return { result, audit, candidateVersion: RECONVEYANCE_PILOT_VERSION, defaultsActivated: false as const };
}
