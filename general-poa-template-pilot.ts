import type { StructuredReleaseOptions } from './structured-release-options';
import { readZip, writeZip, ensureStampPaperSpace, replaceRunText, validateGeneralPoaTemplate, fillGeneralPoaDeed, removeSourceTypingStamp, appendRegistrationPlans, type DeedTemplateSource } from './docx';
import { compileStructuredTemplate, renderStructuredTemplate, separateStructuredReview, type StructuredContract } from './structured-template';
import { sha256 } from './template-library-client';
import { mergeValues, rewritesFor, scheduleMergesFor } from './merge';
import { salePropertyErrors } from './sale-options';
import { poaRelationshipErrors } from './poa-options';
import { partyRecords, scheduleRecords, linkDocumentRecordsForSchedule, type AppState } from './logic';
import { titleCasePlaceName, formatDeedPartyName } from './place-names';
import { isMobileNumber } from './deed-format';
import { partyEntityFields, type PartyType } from './fields';
import { isEntity } from './party-entities';
import type { TemplateFieldContract } from './template-fields';
import { isMinorParty } from './minor-parties';
export const GENERAL_POA_PILOT_SOURCE_HASH = '02ef7a8e78027fbca3b41e5da494953709eaf20dae8f126c75771cd73e7306bc';
export const GENERAL_POA_PILOT_VERSION = 'general-poa-structured-pilot-1';
const paragraph = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const text = (xml:string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const AUTHORITY='\uE300GENERAL_POA_PILOT_AUTHORITY\uE301';
/** Frozen generation copy. GPA's dedicated executor retains semantic ownership. */
export async function prepareGeneralPoaTemplatePilot(bytes:Uint8Array) {
 const sourceHash=await sha256(bytes);
 if(sourceHash!==GENERAL_POA_PILOT_SOURCE_HASH)throw Error('GPA pilot source hash mismatch. Re-review and explicitly version a changed source.');
 const entries=await readZip(bytes),document=entries.find(e=>e.name==='word/document.xml');
 if(!document)throw Error('GPA source missing word/document.xml.');
 let xml=separateStructuredReview(new TextDecoder().decode(document.data)).generation;
 xml=xml.replace('<!--deed-name-case:opening=upper;later=title;other=preserve-->','<!--deed-name-case:opening=entered;later=title;other=preserve-->');
 let section=0;xml=xml.replace(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g,s=>section++===0?s.replace(/(<w:pgMar\b[^>]*w:top=")[^"]+/, '$18208'):s);
 xml=xml.replace(paragraph,p=>replaceRunText(p,/<Execution Date>|<Property State>/g,m=>m[0]==='<Execution Date>'?'<Date>':'<State>'));
 const start='<OPTIONAL PARTY CAPACITY BLOCKS — USE IN PLACE OF THE APPLICABLE OPENING IDENTITY>',end='<END OPTIONAL PARTY CAPACITY BLOCKS>';
 const typed='<IF TYPED BY SELECTED AND NAME AND MOBILE SUPPLIED>',typedEnd='<END OPTIONAL TYPED BY>';
 const required=[start,end,typed,typedEnd],counts=new Map<string,number>();
 const controls:StructuredContract['controls']={'PILOT CAPACITY CATALOGUE':{kind:'if',condition:'catalogue'},'PILOT END CAPACITY':{kind:'endIf'},'PILOT TYPING CATALOGUE':{kind:'if',condition:'catalogue'},'PILOT END TYPING':{kind:'endIf'}};
 xml=xml.replace(paragraph,p=>{
  const t=text(p).trim();if(required.includes(t))counts.set(t,(counts.get(t)||0)+1);
  const marker=t===start?'<PILOT CAPACITY CATALOGUE>':t===end?'<PILOT END CAPACITY>':t===typed?'<PILOT TYPING CATALOGUE>':t===typedEnd?'<PILOT END TYPING>':'';
  if(marker)return replaceRunText(p,/^[\s\S]+$/,()=>marker);
  if(t.startsWith('<WHOLE PROPERTY FLOOR DETAILS')||t.startsWith('<Floor Number>:')||t.startsWith('<OPTIONAL COMPOUND WALL>')||t==='<OPTIONAL PLAN ATTACHMENTS - ONE PER APPLICABLE SCHEDULE>'||/^\[PROPERTY SCHEDULE: [^\]]+\]$/.test(t))return '';
  p=replaceRunText(p,/<Whole Property Floor Details>|<Floor Number>|<Whole Property Floor Area>|<Property Tax Receipt Date>|<Subject House No\.>/g,m=>({'<Whole Property Floor Details>':'Ground Floor: <Nature of House> <Ground Floor Area> square feets First Floor: <Nature of House> <First Floor Area> square feets','<Floor Number>':'Ground Floor','<Whole Property Floor Area>':'<Plinth Area>','<Property Tax Receipt Date>':'<Tax Paid Date>','<Subject House No.>':'<Bearing H.No.>'}[m[0]]||m[0]));
  p=replaceRunText(p,/<Friend \[General\] \/ Attorney Relationship \[Family — repeat per attorney\]>/g,()=>'<Friend/Relationship>');
  p=replaceRunText(p,/,?\s*Within the jurisdictional limits of the Competent Local Authority,\s*<Village>,?/g,()=>AUTHORITY);
  return p;
 });
 for(const marker of required)if(counts.get(marker)!==1)throw Error('GPA pilot boundary missing/duplicated: '+marker);
  // Alias every legacy slot explicitly to a literal presentation value. The
  // structured engine handles declared catalogue conditions; the legacy GPA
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
  xml = renderStructuredTemplate(program, { transaction: { id: 'agreement-source', values } });
  // Highlights/shading in this frozen source mark review additions only.
  xml = xml.replace(/<w:highlight\b[^>]*\/>/g, '').replace(/<w:shd\b[^>]*\/>/g, '');
  document.data = new TextEncoder().encode(xml);
  const adapted = await writeZip(entries);
 const fieldContract:TemplateFieldContract={version:1,fields:['Nala Order Date','Tax Paid Date','Ground Floor Area','First Floor Area','Near / Adjacent'].map((placeholder,i)=>({id:'agreement-pilot-derived-'+i,placeholder,label:placeholder,help:'Existing property-derived binding',type:'text',scope:'property',required:false,options:[],sampleValue:'',extractionEnabled:false,extractionDescription:'',evidenceContext:'current'}))};
 const validation=await validateGeneralPoaTemplate(adapted,fieldContract);
 if(!validation.valid)throw Error('GPA pilot contract rejected: '+validation.errors.join(' '));
 const adaptedHash=await sha256(adapted);
 const source:DeedTemplateSource={kind:'custom',name:GENERAL_POA_PILOT_VERSION,hash:adaptedHash,bytes:adapted,validation,fieldContract};
 return {source,audit:{sourceHash,adaptedHash,retainedBindings:[...retained].sort(),removedRegions:['review appendix','capacity catalogue','standalone floor/wall instructions (property executor owns repetition)','property review labels','plan and typing catalogue']}};
}
/** Candidate-only entry point: no defaults, saved data, publication or UI writes. */
export async function renderGeneralPoaTemplatePilot(bytes: Uint8Array, state: AppState, attachments: StructuredReleaseOptions & { plans?: { schedule: number; png: Uint8Array }[]; typingStamp?: { name: string; mobile: string; place?: string } } = {}) {
  if(JSON.stringify(state).includes(AUTHORITY))throw Error('GPA: entered value contains a reserved template marker.');
  if (state.deedType !== 'GPA/Power of Attorney') throw Error('The GPA/Power of Attorney pilot accepts GPA/Power of Attorney only.');
  const unique = (label: string, records: { id: string }[]) => {
    const ids = new Set<string>();
    for (const record of records) {
      if (!record.id || ids.has(record.id)) throw Error('Missing/duplicate ' + label + ' record ID.');
      ids.add(record.id);
    }
  };
  for (const side of ['executant', 'claimant'] as const) { unique(side, partyRecords(state, side)); unique(side+' saved identity', [{id:(side==='executant'?state.primaryExecutantId:state.primaryClaimantId)||'primary'}, ...(side==='executant'?state.additionalExecutants:state.additionalClaimants)]); }
  unique('property', scheduleRecords(state));
  // Sale authority is inactive in GPA and is retained without interpretation.
  unique('payment', state.payments);
  for (const property of scheduleRecords(state)) {
    unique('title for ' + property.id, linkDocumentRecordsForSchedule(state, property.id));
    unique('structure for ' + property.id, state.structureDetailsBySchedule?.[property.id]?.rows || []);
    if(property.category==='Flat'){
      const unbound=['developmentDocNo','developmentDocDate','developmentSro','developmentSroCode','supplementalDocNo','supplementalDocDate','supplementalSro','supplementalSroCode','stiltFloors','upperFloors'].filter(key=>property.values[key]?.trim());
      if(unbound.length && !attachments.propertyRecordExtensions)throw Error('GPA property '+property.id+': the frozen source has no reviewed development/allotment binding for '+unbound.join(', ')+'. Add reviewed source recitals before generating; saved details are retained.');
    }
  }
  for(const [index,record] of [{id:state.primaryExecutantId||'primary',values:state.form},...state.additionalExecutants].entries()) {
    if(isEntity(record.values,'executant'))continue;
    const guardian=(record.values.executantPartyType||'').startsWith('Guardian');
    const unsupported=isMinorParty(record.values,'executant')?['GuardianOccupation','GuardianPan']:guardian?['WardGender','WardRelation','WardRelativeName','WardOccupation','WardAadhaar','WardPan','WardMobile','WardHNo','WardLocality','WardVillage','WardMandal','WardDistrict','WardState','WardPinCode']:[];
    const missing=unsupported.filter(key=>record.values['executant'+key]?.trim());
    if(missing.length && !attachments.completeIdentityFields)throw Error(`GPA executant ${index+1}: the reviewed template executor has no supported binding for ${missing.join(', ')}. Add reviewed source bindings before generating; saved details are retained.`);
  }
  const unsupportedEntityFields=['EntityMobile','EntityEmail','EntityAadhaar','EntityTin','EntityTan','EntityIdProof','EntityIdProofNo','EntityForm9798','EntityLandmark','FirmSubtype','CompanyClassification','SocietyClassification','SocietyTenureFrom','SocietyTenureTo','SocietyRegistrationYear','SocietyNoc','OtherEntityKind'];
  for(const side of ['executant','claimant'] as const)for(const [index,record] of partyRecords(state,side).entries()) {
    if(!isEntity(record.values,side))continue;
    const active=partyEntityFields(side,record.values[side+'PartyType'] as PartyType);
    const missing=active.filter(field=>unsupportedEntityFields.some(suffix=>field.id===side+suffix)&&record.values[field.id]?.trim());
    if(missing.length && !attachments.completeIdentityFields)throw Error(`GPA ${side} ${index+1}: the reviewed template has no supported binding for ${missing.map(field=>field.label).join(', ')}. Add reviewed source bindings before generating; saved details are retained.`);
    const id=(index===0?(side==='executant'?state.primaryExecutantId:state.primaryClaimantId)||'primary':record.id);
    const people=state.partyPeopleByParty?.[side+'|'+id];
    if(people){unique(side+' representatives '+id,people.representatives||[]);unique(side+' members '+id,people.members||[]);}
  }
  const errors = [...salePropertyErrors(state)];
  if(!['General Power of Attorney','General Power of Attorney Family'].includes(state.draft))errors.push('Choose General Power of Attorney or General Power of Attorney Family.');
  errors.push(...poaRelationshipErrors(state));
  for(const [i,p] of partyRecords(state,'executant').entries())if(!isEntity(p.values,'executant')&&!p.values.executantRelation?.trim())errors.push('Principal '+(i+1)+': choose a relation.');
  if (attachments.typingStamp && (!attachments.typingStamp.name.trim() || !isMobileNumber(attachments.typingStamp.mobile))) errors.push('Enter the name and a 10-digit mobile number for the Typed By stamp.');
  if (errors.length) throw Error(errors.join(' '));
  const { source, audit } = await prepareGeneralPoaTemplatePilot(bytes);
  const values = mergeValues(state), schedules = scheduleMergesFor(state);
  values['Poa Variant']=state.draft==='General Power of Attorney Family'?'general-power-of-attorney-family':'general-power-of-attorney';

  const placeName = (value: string | undefined, label: string) => value?.trim().replace(new RegExp('(?:\\s+' + label + ')+$', 'i'), '') || '';
  for (const schedule of schedules) for (const record of [schedule.values, schedule.titleValues].filter(Boolean) as Record<string,string>[]) {
    record.Village = placeName(record.Village, 'Village');
    record.Mandal = placeName(record.Mandal, 'Mandal');
  }
  if (!schedules.length) throw Error('GPA pilot requires a property.');
  if (values['Minor Representation Complete'] === 'false') throw Error(values['Minor Representation Errors'] || 'Complete minor representation details.');
  const rewrites = rewritesFor(state);
  // Entity recitals are composed by the existing record executor. Protect only
  // their own entered names from its subsequent prose casing, never later
  // payment/form references or another party's identity.
  const entityNames=new Map<string,string>();
  const registrationMarkers=new Set<string>();
  if(JSON.stringify(state).includes('\uE310')||JSON.stringify(state).includes('\uE311'))throw Error('GPA: entered value contains a reserved identity marker.');
  for(const rewrite of rewrites.filter(r=>r.partyRole))for(const record of rewrite.records||[]){
    if(!record['ENTITY RECITAL'])continue;
    const canonical=new Map<string,string>();
    for(const [key,value] of Object.entries(record))if(/^Presentation Name \d+$/.test(key)&&value.trim()){
      const lower=value.toLocaleLowerCase('en-IN');
      if(canonical.has(lower)&&canonical.get(lower)!==value)throw Error('GPA: ambiguous entered name casing in one entity identity.');
      canonical.set(lower,value);
    }
    const escaped=[...canonical.keys()].sort((a,b)=>b.length-a.length).map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
    if(escaped.length)record['ENTITY RECITAL']=record['ENTITY RECITAL'].replace(new RegExp('(?<![\\p{L}\\p{N}])(?:'+escaped.join('|')+')(?![\\p{L}\\p{N}])','giu'),match=>{
      const marker='\uE310'+entityNames.size+'\uE311';entityNames.set(marker,canonical.get(match.toLocaleLowerCase('en-IN'))!);
      // The legacy GPA section-placement lookup searches the first principal's
      // registration name in the already-rendered identity. Project that lookup
      // to the protected token; restore the later form occurrence to Title Case.
      if(rewrite.partyRole==='executant'&&record['Registration Name']?.toLocaleLowerCase('en-IN')===match.toLocaleLowerCase('en-IN')){record['Registration Name']=marker;registrationMarkers.add(marker);}
      return marker;
    });
    record['ENTITY RECITAL']=record['ENTITY RECITAL'].replace(/, represented by\s*____\s*$/,'');
  }
  for (const record of [values, ...rewrites.flatMap(rewrite => rewrite.records || [])]) {
    for (const key of Object.keys(record)) {
      const component = /^(?:Executant|Claimant|Principal|Attorney) (Village|Mandal)$/i.exec(key);
      if (component) record[key] = placeName(record[key], component[1]);
    }
  }
  const result = await fillGeneralPoaDeed(entityNames.size?{...values,'Stamp Paper Margin':'None','Stamp Paper Count':'1'}:values, rewrites, schedules, source);
  if (result.unmapped.length) throw Error('Unresolved GPA pilot fields: ' + result.unmapped.join(', '));
  const output = await readZip(new Uint8Array(await result.blob.arrayBuffer()));
  const doc = output.find(e => e.name === 'word/document.xml')!;
  let authority=0;
  let outputXml=removeSourceTypingStamp(new TextDecoder().decode(doc.data));
  for(const [marker,name] of entityNames){
    let count=0;outputXml=outputXml.replace(paragraph,p=>replaceRunText(p,new RegExp(marker,'g'),()=>{count++;return registrationMarkers.has(marker)&&count>1?formatDeedPartyName(name):name;}));
    if(count!==(registrationMarkers.has(marker)?2:1))throw Error('GPA entity identity marker count mismatch.');
  }
  outputXml=outputXml.replace(paragraph,p=>replaceRunText(p,new RegExp(AUTHORITY,'g'),()=>{
    const schedule=scheduleRecords(state)[authority++];
    if(!schedule)throw Error('GPA jurisdiction binding count mismatch.');
    const place=titleCasePlaceName(schedule.values.village||'');
    const office=titleCasePlaceName(schedule.values.localAuthorityType||'');
    return place&&office?', Within the jurisdictional limits of the '+office+', '+place+',':'';
  }));
  if(authority!==schedules.length)throw Error('GPA jurisdiction binding count mismatch.');
  if(entityNames.size)outputXml=ensureStampPaperSpace(outputXml,values['Stamp Paper Margin'],values['Stamp Paper Count']);
  doc.data = new TextEncoder().encode(outputXml);
  result.blob = new Blob([await writeZip(output) as any], { type: result.blob.type });
  result.blob = await appendRegistrationPlans(result.blob, attachments.plans || [], attachments.typingStamp);
  return { result, audit, candidateVersion: GENERAL_POA_PILOT_VERSION, defaultsActivated: false as const };
}
