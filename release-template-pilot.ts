import type { StructuredReleaseOptions } from './structured-release-options';
import { readZip, writeZip, replaceRunText, validateReleaseTemplate, fillReleaseDeed, removeSourceTypingStamp, appendRegistrationPlans, type DeedTemplateSource } from './docx';
import { compileStructuredTemplate, renderStructuredTemplate, separateStructuredReview, type StructuredContract } from './structured-template';
import { sha256 } from './template-library-client';
import { mergeValues, rewritesFor, scheduleMergesFor } from './merge';
import { partyRecords, scheduleRecords, linkDocumentRecordsForSchedule, type AppState } from './logic';
import { releaseErrors, releasedTotal, type ReleasePartyShare } from './release';
import { releaseParties } from './release';
import { isMobileNumber } from './deed-format';
import { isCompoundWall } from './house-valuation';
import { STRUCTURE_TYPE_OPTIONS, partyEntityFields, type PartyType } from './fields';
import { isEntity } from './party-entities';
import type { TemplateFieldContract } from './template-fields';
import { housePtinPairsForSources, parsePropertyHousePtinPairs } from './property-house-ptin';
import { salePropertyErrors } from './sale-options';
import { isMinorParty } from './minor-parties';

export const RELEASE_PILOT_SOURCE_HASH = '5c11ad6ecc3a14255ec25fb87c1d0937b37ca811bfe7a0fde928c51cd4cb2789';
export const RELEASE_PILOT_VERSION = 'release-structured-pilot-1';
const paragraph = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const plain = (xml: string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const FLOOR_NATURE = '\uE300RELEASE_PILOT_FLOOR_NATURE\uE301';
export interface ReleasePilotAudit { sourceHash: string; adaptedHash: string; retainedBindings: string[]; removedRegions: string[] }

/** Source-pinned generation copy only; dynamic record execution remains in the
 * dedicated Release merger. No default/publication or saved-data mutation. */
export async function prepareReleaseTemplatePilot(bytes: Uint8Array): Promise<{ source: DeedTemplateSource; audit: ReleasePilotAudit }> {
  const sourceHash=await sha256(bytes);
  if(sourceHash!==RELEASE_PILOT_SOURCE_HASH)throw Error('Release pilot source hash mismatch. Re-review and explicitly version a changed source.');
  const entries=await readZip(bytes),doc=entries.find(e=>e.name==='word/document.xml');
  if(!doc)throw Error('Release source is missing word/document.xml.');
  let xml=separateStructuredReview(new TextDecoder().decode(doc.data)).generation;
  xml=xml.replace('<!--deed-name-case:opening=upper;later=title;other=preserve-->','<!--deed-name-case:opening=entered;later=title;other=preserve-->');
  const start='<OPTIONAL PARTY CAPACITY BLOCKS — USE IN PLACE OF THE APPLICABLE OPENING IDENTITY>',end='<END OPTIONAL PARTY CAPACITY BLOCKS>';
  const whole='<WHOLE PROPERTY FLOOR DETAILS — REPEAT PER FLOOR>',released='<RELEASED FLOOR DETAILS — REPEAT PER FLOOR>';
  const wholeExample='<Floor Number>: <Nature of House> <Whole Property Floor Area> square feets. Total: <Plinth Area> square feets.';
  const releasedExample='<Floor Number>: <Nature of House> <Released Floor Area> square feets. Total: <Shared Plinth Area> square feets.';
  const wall='<OPTIONAL COMPOUND WALL> Compound Wall: <Compound Wall Length> R.Fts.';
  const typed='<IF TYPED BY SELECTED AND NAME AND MOBILE SUPPLIED>',typedEnd='<END OPTIONAL TYPED BY>';
  const family='<FAMILY RELEASE: repeat the following source relationship recital for the applicable named releasor/releasee pair; CO-OWNER RELEASE: use the existing joint-possession recital>';
  const replacements=new Map([[start,'<PILOT CAPACITY CATALOGUE>'],[end,'<PILOT END CAPACITY>'],[typed,'<PILOT TYPING CATALOGUE>'],[typedEnd,'<PILOT END TYPING>']]);
  const required=[start,end,whole,released,wholeExample,releasedExample,wall,typed,typedEnd,family],counts=new Map<string,number>();
  xml=xml.replace(paragraph,p=>{
    const text=plain(p).trim();
    if(required.includes(text))counts.set(text,(counts.get(text)||0)+1);
    if(replacements.has(text))return replaceRunText(p,/^[\s\S]+$/,()=>replacements.get(text)!);
    if([whole,released,wholeExample,releasedExample,wall,family,'<OPTIONAL PLAN ATTACHMENTS — ONE PER APPLICABLE SCHEDULE>'].includes(text)||/^\[PROPERTY SCHEDULE: [^\]]+\]$/.test(text))return '';
    if(/^SIGNATURE OF THE RELEASOR\.SIGNATURE OF THE RELEASEE\.$/.test(text))return replaceRunText(p,/^[\s\S]+$/,()=> 'SIGN/S OF THE RELEASOR/S. SIGN/S OF THE RELEASEE/S.');
    if(/^Nala Order:/i.test(text))p=replaceRunText(p,/<Nala Order Date>/g,()=>'<Link Doct.Date>');
    if(/^Property Tax:/i.test(text))p=replaceRunText(p,/<Property Tax Receipt Date>/g,()=>'<Link Doct.Date>');
    // The existing assessment binding already serializes each paired house
    // after its own PTIN; this extra review suffix would duplicate that list.
    if(/^Tax\/Assessment & Identification Particulars:/i.test(text))p=replaceRunText(p,/ bearing H\.No\.<Subject House No\.>/g,()=> '');
    // Existing Release executors replace these recognized prototypes with each
    // property's full floors and each person's proportional released floors.
    return replaceRunText(p,/<Whole Property Floor Details>|<Released Floor Details>|<Floor Number>|<Released Floor Area>|<Subject House No\.>/g,m=>({
      '<Whole Property Floor Details>':'Ground Floor: <Nature of House> <Plinth Area> square feets First Floor: <Nature of House> <Plinth Area> square feets',
      '<Released Floor Details>':'Ground Floor: <Nature of House> <Shared Plinth Area> square feets & First Floor: <Nature of House> <Shared Plinth Area> square feets',
      '<Floor Number>':'In Ground Floor','<Released Floor Area>':'<Shared Plinth Area>','<Subject House No.>':'<Bearing H.No.>',
    }[m[0]]!));
  });
  for(const marker of required)if(counts.get(marker)!==1)throw Error('Release pilot boundary missing/duplicated: '+marker);
  xml=xml.replace(paragraph,p=>replaceRunText(replaceRunText(p,/,?\s*Within the jurisdictional limits of the Competent Local Authority,\s*<Village>,?/g,()=>'<Pilot Local Authority Phrase>'),/<Pin Code>,,/g,()=>'<Pin Code>,'));
  // The repeated annexure prototype owns its own roof; do not let the legacy
  // global Nature of House slot attribute one floor's description to another.
  xml=xml.replace(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g,row=>/In Ground Floor/.test(plain(row))&&/<Shared Plinth Area>/.test(plain(row))?replaceRunText(row,/<Nature of House>/g,()=>FLOOR_NATURE):row);
  const controls:StructuredContract['controls']={'PILOT CAPACITY CATALOGUE':{kind:'if',condition:'catalogue'},'PILOT END CAPACITY':{kind:'endIf'},'PILOT TYPING CATALOGUE':{kind:'if',condition:'catalogue'},'PILOT END TYPING':{kind:'endIf'}};
  const fields:StructuredContract['fields']={'PILOT PRINT CATALOGUE':{scope:'transaction',key:'printCatalogue'}};
  const values:Record<string,string>={printCatalogue:''},retained=new Set<string>();let slot=0;
  xml=xml.replace(paragraph,p=>replaceRunText(p,/<([^<>]+)>/g,m=>{
    if(Object.hasOwn(controls,m[1]))return m[0];
    const key='slot'+slot++;retained.add(m[1]);fields[key]={scope:'transaction',key};values[key]=m[0];return '<'+key+'>';
  }));
  xml=renderStructuredTemplate(compileStructuredTemplate(xml,{version:1,fields,controls,conditions:{catalogue:{present:'PILOT PRINT CATALOGUE'}}}),{transaction:{id:'release-source',values}});
  xml=xml.replace(/<w:highlight\b[^>]*\/>/g,'').replace(/<w:shd\b[^>]*\/>/g,'');
  const fieldContract:TemplateFieldContract={version:1,fields:['Near / Adjacent','Pilot Local Authority Phrase'].map((placeholder,i)=>({id:'release-pilot-derived-'+i,placeholder,label:placeholder,help:'Existing property-scoped binding',type:'text',scope:'property',required:false,options:[],sampleValue:'near',extractionEnabled:false,extractionDescription:'',evidenceContext:'current'}))};
  doc.data=new TextEncoder().encode(xml);const adapted=await writeZip(entries),validation=await validateReleaseTemplate(adapted,fieldContract);
  if(!validation.valid)throw Error('Release pilot contract rejected: '+validation.errors.join(' '));
  const adaptedHash=await sha256(adapted);
  return {source:{kind:'custom',name:RELEASE_PILOT_VERSION,hash:adaptedHash,bytes:adapted,validation,fieldContract},audit:{sourceHash,adaptedHash,retainedBindings:[...retained].sort(),removedRegions:['marked review appendix','party capacity catalogue (active record identities supplied by Release executor)','floor/wall review instructions (actual schedule records retained)','property review labels','family routing instruction (named stable-ID relationship executor)','plan/typing catalogue (optional attachment executor)']}};
}

export async function renderReleaseTemplatePilot(bytes:Uint8Array,state:AppState,attachments:StructuredReleaseOptions & {plans?:{schedule:number;png:Uint8Array}[];typingStamp?:{name:string;mobile:string;place?:string}}={}) {
  if(state.deedType!=='Release')throw Error('The Release pilot accepts Release drafts only.');
  if(!['Family Release','Co-owner Release'].includes(state.draft))throw Error('Choose Family Release or Co-owner Release.');
  if(JSON.stringify(state).includes(FLOOR_NATURE))throw Error('Release: an entered value contains a reserved template marker. Remove that marker before generation.');
  const unique=(label:string,rows:{id:string}[])=>{const ids=new Set<string>();for(const row of rows){if(!row.id||ids.has(row.id))throw Error('Missing/duplicate '+label+' record ID.');ids.add(row.id);}};
  for(const side of ['executant','claimant'] as const){unique(side,partyRecords(state,side));unique(side+' identity',releaseParties(state,side));unique(side+' saved identity',[{id:(side==='executant'?state.primaryExecutantId:state.primaryClaimantId)||'primary'},...(side==='executant'?state.additionalExecutants:state.additionalClaimants)]);}
  for(const [index,record] of [{id:state.primaryExecutantId||'primary',values:state.form},...state.additionalExecutants].entries()) {
    if(isEntity(record.values,'executant'))continue;
    const guardian=(record.values.executantPartyType||'').startsWith('Guardian');
    const unsupported=isMinorParty(record.values,'executant')?['GuardianOccupation','GuardianPan']:guardian?['WardGender','WardRelation','WardRelativeName','WardOccupation','WardAadhaar','WardPan','WardMobile','WardHNo','WardLocality','WardVillage','WardMandal','WardDistrict','WardState','WardPinCode']:[];
    const missing=unsupported.filter(key=>record.values['executant'+key]?.trim());
    if(missing.length && !attachments.completeIdentityFields)throw Error(`Release executant ${index+1}: the reviewed template executor has no supported binding for ${missing.join(', ')}. Add reviewed source bindings before generating; saved details are retained.`);
  }
  const unsupportedEntityFields=['EntityMobile','EntityEmail','EntityAadhaar','EntityTin','EntityTan','EntityIdProof','EntityIdProofNo','EntityForm9798','EntityLandmark','FirmSubtype','CompanyClassification','SocietyClassification','SocietyTenureFrom','SocietyTenureTo','SocietyRegistrationYear','SocietyNoc','OtherEntityKind'];
  for(const side of ['executant','claimant'] as const)for(const [index,record] of partyRecords(state,side).entries()) {
    if(!isEntity(record.values,side))continue;
    const active=partyEntityFields(side,record.values[side+'PartyType'] as PartyType);
    const missing=active.filter(field=>unsupportedEntityFields.some(suffix=>field.id===side+suffix)&&record.values[field.id]?.trim());
    if(missing.length && !attachments.completeIdentityFields)throw Error(`Release ${side} ${index+1}: the reviewed template has no supported binding for ${missing.map(field=>field.label).join(', ')}. Add reviewed source bindings before generating; saved details are retained.`);
    const id=(index===0?(side==='executant'?state.primaryExecutantId:state.primaryClaimantId)||'primary':record.id);
    const people=state.partyPeopleByParty?.[side+'|'+id];
    if(people){unique(side+' representatives '+id,people.representatives||[]);unique(side+' members '+id,people.members||[]);}
  }
  unique('property',scheduleRecords(state));unique('payment',state.payments);unique('relationship',state.releaseData?.relationships||[]);
  for(const property of scheduleRecords(state)){unique('title for '+property.id,linkDocumentRecordsForSchedule(state,property.id));unique('structure for '+property.id,state.structureDetailsBySchedule?.[property.id]?.rows||[]);}
  const errors=[...releaseErrors(state),...salePropertyErrors(state)];
  if(attachments.typingStamp&&(!attachments.typingStamp.name.trim()||!isMobileNumber(attachments.typingStamp.mobile)))errors.push('Enter the name and a 10-digit mobile number for the Typed By stamp.');
  if(errors.length)throw Error(errors.join(' '));
  const {source,audit}=await prepareReleaseTemplatePilot(bytes),values=mergeValues(state),schedules=scheduleMergesFor(state),rewrites=rewritesFor(state);
  if(!schedules.length)throw Error('Release pilot requires a property.');
  if(values['Minor Representation Complete']==='false')throw Error(values['Minor Representation Errors']||'Complete minor representation details.');
  const placeName=(value:string|undefined,label:string)=>value?.trim().replace(new RegExp('(?:\\s+'+label+')+$','i'),'')||'';
  for(const [index,schedule] of schedules.entries()) {
    for(const record of [schedule.values,schedule.titleValues].filter(Boolean) as Record<string,string>[]) {
      record['Pilot Local Authority Phrase']=record.Village?.trim()?', Within the jurisdictional limits of the '+(record['Local Authority Type']||'Competent Local Authority')+', '+record.Village+',':',';
      record.Village=placeName(record.Village,'Village');record.Mandal=placeName(record.Mandal,'Mandal');
    }
    const property=scheduleRecords(state)[index];
    const pairs=parsePropertyHousePtinPairs(housePtinPairsForSources({...property.values,category:property.category},linkDocumentRecordsForSchedule(state,property.id)));
    if(pairs?.some(row=>row.houseNo&&!row.ptin)&&schedule.titleValues) {
      const identification=pairs.filter(row=>row.ptin||row.houseNo).map((row,i)=>row.ptin?`${i?'under Assessment No.':''}${row.ptin}${row.houseNo?' bearing H.No.'+row.houseNo:''}`:`${i?'separately identified by ':''}bearing H.No.${row.houseNo}`).join('; ');
      schedule.titleValues['Partial House Identification']=pairs.filter(row=>row.ptin||row.houseNo).map(row=>row.ptin?'under Assessment No.'+row.ptin+(row.houseNo?' bearing H.No.'+row.houseNo:''):'bearing H.No.'+row.houseNo).join('; ');
      schedule.titleValues['P.T.I.No.']=identification;
    }
  }
  for(const record of [values,...rewrites.flatMap(r=>r.records||[])])for(const key of Object.keys(record)){const component=/^(?:Executant|Claimant) (Village|Mandal)$/i.exec(key);if(component)record[key]=placeName(record[key],component[1]);}
  const roofs=schedules.flatMap(schedule=>{
    if(!['IF HOUSE','IF HOUSE SEMI FINISHED'].includes(schedule.variant)||!releasedTotal(JSON.parse(schedule.values['Release Releasor Shares']||'[]') as ReleasePartyShare[],schedule.values['Release Legacy Share']))return [];
    return (schedule.structureDetails?.rows||[]).filter(row=>!isCompoundWall(row)&&row.builtUpAreaSqFt.trim()).map(row=>row.structureType==='Other / Custom Structure'?row.customStructureType||schedule.values['Nature of House']||'':STRUCTURE_TYPE_OPTIONS.includes(row.structureType)?schedule.values['Roof Material']||schedule.values['Nature of House']||'':row.structureType||schedule.values['Nature of House']||'');
  });
  const result=await fillReleaseDeed(values,rewrites,schedules,source);
  if(result.unmapped.length)throw Error('Unresolved Release pilot fields: '+result.unmapped.join(', '));
  const output=await readZip(new Uint8Array(await result.blob.arrayBuffer())),doc=output.find(e=>e.name==='word/document.xml')!;let roof=0;
  let xml=removeSourceTypingStamp(new TextDecoder().decode(doc.data));
  xml=xml.replace(paragraph,p=>replaceRunText(p,new RegExp(FLOOR_NATURE,'g'),()=>{if(roof>=roofs.length)throw Error('Release floor binding count mismatch.');return roofs[roof++];}));
  if(roof!==roofs.length)throw Error('Release floor binding count mismatch.');
  doc.data=new TextEncoder().encode(xml);result.blob=new Blob([await writeZip(output) as any],{type:result.blob.type});
  result.blob=await appendRegistrationPlans(result.blob,attachments.plans||[],attachments.typingStamp);
  return {result,audit,candidateVersion:RELEASE_PILOT_VERSION,defaultsActivated:false as const};
}
