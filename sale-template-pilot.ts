import { groupedSaleBridge } from './sale-grouped-source';
import { GROUPED_SALE_HASHES } from './sale-grouped-version';
import { SALE_FINAL_HASH, SALE_V15_HASH, SALE_V16_HASH, SALE_FINAL_OPTIONS, saleFinalRecordErrors } from './sale-final-fields';
import { readZip, writeZip, replaceRunText, validateSaleDeedTemplate, fillSaleDeed, removeSourceTypingStamp, appendRegistrationPlans, type DeedTemplateSource } from './docx';
import { compileStructuredTemplate, renderStructuredTemplate, separateStructuredReview, type StructuredContract } from './structured-template';
import { sha256 } from './template-library-client';
import { mergeValues, rewritesFor, scheduleMergesFor } from './merge';
import { saleAuthorityErrors, salePropertyErrors } from './sale-options';
import { partyRecords, scheduleRecords, linkDocumentRecordsForSchedule, type AppState } from './logic';
import type { TemplateFieldContract } from './template-fields';
import { isMobileNumber } from './deed-format';

/** Frozen review source only. Never a new bundled or published default. */
export const SALE_PILOT_SOURCE_HASH = 'ad5c7152db5e8bc0445fba71071f94b327caf1d3cea00cf3497671ce93a7cc55';
export const SALE_PILOT_VERSION = 'sale-structured-pilot-1';
const paragraph = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const text = (xml: string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => m[1]).join('').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Explicit source-region adapter. Retained slots are passed to the existing
 * record-scoped Sale merger, not resolved against a global first-party map.
 * This bridge keeps authority, guardian, floor and enclosure policies in one
 * implementation while the remaining deed families migrate. */
export async function prepareSaleTemplatePilot(bytes: Uint8Array, groupedState?: AppState): Promise<{ source: DeedTemplateSource; audit: { sourceHash: string; adaptedHash: string; retainedBindings: string[]; removedRegions: string[] } }> {
  const sourceHash = await sha256(bytes);
  const grouped=GROUPED_SALE_HASHES.includes(sourceHash);
  if(grouped && !groupedState)throw Error('Experimental Sale requires its grouped draft.');
  const v15 = grouped || [SALE_V15_HASH,SALE_V16_HASH].includes(sourceHash);
  const finalSource = sourceHash === SALE_FINAL_HASH || v15;
  if (!finalSource && sourceHash !== SALE_PILOT_SOURCE_HASH) throw Error('Sale pilot source hash mismatch. Re-review and explicitly version a changed source.');
  const entries = await readZip(grouped ? await groupedSaleBridge(bytes, groupedState!) : bytes);
  const document = entries.find(e => e.name === 'word/document.xml');
  if (!document) throw Error('Sale source is missing word/document.xml.');
  let sourceXml = new TextDecoder().decode(document.data);
  if (finalSource) {
    // Word saves do not retain the original XML comment. Recognize the exact
    // approved trailing heading, then use the same body-level review boundary.
    sourceXml = sourceXml.replace(paragraph, p => text(p).trim() === 'CURRENT TEMPLATE REVIEW CONTROLS - DO NOT PRINT' ? '<!--current-draft-audit-controls-->' + p : p);
  }
  let xml = separateStructuredReview(sourceXml).generation;
  if (finalSource) {
    xml = xml.replace('<w:body>', '<!--deed-name-case:opening=entered;later=title;other=preserve--><w:body><!--sale-final-v14-->');
    xml = xml.replace(paragraph, p => {
      const t = text(p).trim();
      if (!v15 && /^\d+\.\S/.test(t)) p = replaceRunText(p, /^(\d+)\./, m => m[1] + '. ');
      if (/^<\s*(?:END\s+)?IF (?:UNDIVIDED SHARE|CONFIRMING PARTY\/CONSENTING PARTY\/LEGAL HEIR)\s*>$/i.test(t)) return '';
      p = replaceRunText(p, /<Market of Value ₹\/->/g, () => '<Market of Value Rs./->');
      p = replaceRunText(p, /<\s*State\s*>/g, () => '<Property State>');
      // Conditions are evaluated per selected property/party in the Sale executor.
      return p;
    });
  }
  if (v15) {
    const originalParagraphs = [...sourceXml.matchAll(paragraph)].map(m=>m[0]);
    const first = originalParagraphs.findIndex(p=>text(p).trim()==='<IF TYPED BY SELECTED AND NAME AND MOBILE SUPPLIED>');
    const last = originalParagraphs.findIndex((p,i)=>i>first && text(p).trim()==='<END OPTIONAL TYPED BY>');
    if(first<0||last<first)throw Error('Sale v15 typing source boundary is incomplete.');
    entries.push({name:'customXml/deedcraft-sale-typing.xml',data:new TextEncoder().encode('<stamp xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+originalParagraphs.slice(first+1,last).join('')+'</stamp>')});
    xml=xml.replace('<w:body>','<!--sale-source-exact--><w:body>');
    xml=xml.replace(paragraph,p=>{
      const t=text(p).trim();
      if(t==='<IF G.P.A/A.G.P.A DECLARATION>')return replaceRunText(p,/[\s\S]+/,()=>'<IF GPA AGPA DECLARATION>');
      if(/^<(?:END )?IF THE CONFIRMING PARTY\/CONSENTING PARTY\/LEGAL HEIR\s*>$/.test(t))return '';
      return p;
    });
  }
  // The later 21-11 master clarification supersedes this older review hint.
  // A source document cannot undo the user's permanent entered-case policy.
  xml = xml.replace('<!--deed-name-case:opening=upper;later=title;other=preserve-->', '<!--deed-name-case:opening=entered;later=title;other=preserve-->');
  const start = '<OPTIONAL PARTY CAPACITY BLOCKS — USE IN PLACE OF THE APPLICABLE OPENING IDENTITY>';
  const end = '<END OPTIONAL PARTY CAPACITY BLOCKS>';
  const floor = '<REPEAT FLOOR DETAILS: <Floor Number>: <Nature of House> <Floor Area> square feets; TOTAL: <Plinth Area> square feets>';
  const typed = '<IF TYPED BY SELECTED AND NAME AND MOBILE SUPPLIED>';
  const typedEnd = '<END OPTIONAL TYPED BY>';
  const controls: StructuredContract['controls'] = {
    'PILOT CAPACITY CATALOGUE': { kind: 'if', condition: 'catalogue' },
    'PILOT END CAPACITY': { kind: 'endIf' },
    'PILOT TYPING CATALOGUE': { kind: 'if', condition: 'catalogue' },
    'PILOT END TYPING': { kind: 'endIf' },
  };
  const counts = new Map<string, number>();
  xml = xml.replace(paragraph, p => {
    const t = text(p).trim();
    // The current Sale executor inserts optional allocations as operative point
    // 2 itself. Remove only this exact source slot to avoid a duplicate clause;
    // restore the following source numbers before that insertion renumbers them.
    if (!v15 && t.replace(/^2\.\s*THE Vendors/, '2. The vendors') === '2. The vendors convey the Schedule Property in the following undivided shares: <Optional Vendor Allocations>. The vendees acquire the Schedule Property in the following undivided shares: <Optional Vendee Allocations>.') return '';
    for (const marker of [start, end, floor, typed, typedEnd]) if (t === marker) counts.set(marker, (counts.get(marker) || 0) + 1);
    const replacement = t === start ? '<PILOT CAPACITY CATALOGUE>' : t === end ? '<PILOT END CAPACITY>' : t === typed ? '<PILOT TYPING CATALOGUE>' : t === typedEnd ? '<PILOT END TYPING>' : undefined;
    if (replacement) return replaceRunText(p, /^[\s\S]+$/, () => replacement);
    // Floor details are already emitted from each property's structure records.
    if (t === floor || t === '<OPTIONAL PLAN ATTACHMENTS — ONE PER APPLICABLE SCHEDULE>' || t === '<OPTIONAL COMPOUND WALL>' || /^\[PROPERTY SCHEDULE: [^\]]+\]$/.test(t)) return '';
    return p;
  });
  // Adapt the review floor prototype to the existing repeating styled row.
  xml = xml.replace(paragraph, p => replaceRunText(p, /<Floor Details>|<Floor Number>|<Floor Area>|<Property Tax Receipt Date>|<Subject House No\.|<Compound Wall Length>/g, m => ({
    '<Floor Details>': '<Floors> Floor/s', '<Floor Number>': 'Ground Floor', '<Floor Area>': '<Plinth Area>',
    '<Property Tax Receipt Date>': '<Tax Paid Date>', '<Subject House No.': '<Bearing H.No.',
    '<Compound Wall Length>': '<Pilot Compound Wall Length>',
  }[m[0]] || m[0])));
  xml = xml.replace(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g, row => text(row).includes('<Pilot Compound Wall Length>') ? '' : row);
  for (const marker of [start, end, floor, typed, typedEnd]) if (counts.get(marker) !== 1) throw Error('Sale pilot boundary missing/duplicated: ' + marker);
  let operative = false;
  xml = xml.replace(paragraph, p => {
    const t = text(p).trim();
    if (/^NOW THIS SALE DEED WITNESSETH AS FOLLOWS/.test(t)) { operative = true; return p; }
    if (!v15 && operative && /^\d+\.\s*/.test(t)) return replaceRunText(p, /^(\s*)(\d+)\./, m => m[1] + (Number(m[2]) > 2 ? Number(m[2]) - 1 : Number(m[2])) + '.');
    if (t) operative = false;
    return p;
  });
  // Alias every legacy slot explicitly to a literal presentation value. The
  // structured engine handles declared catalogue conditions; the legacy Sale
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
  xml = renderStructuredTemplate(program, { transaction: { id: 'sale-source', values } });
  // Highlights/shading in this frozen source mark review additions only.
  xml = xml.replace(/<w:highlight\b[^>]*\/>/g, '').replace(/<w:shd\b[^>]*\/>/g, '');
  document.data = new TextEncoder().encode(xml);
  const adapted = await writeZip(entries);
  // These are existing derived/record values, not newly collected user fields.
  const fieldContract: TemplateFieldContract = { version: 1, fields: ['UTR No.', 'Near / Adjacent', ...(v15?['Optional Vendor Allocations','Optional Vendee Allocations']:[])].map((placeholder, i) => ({ id: 'sale-pilot-derived-' + i, placeholder, label: placeholder, help: 'Sale pilot record binding', type: 'text', scope: 'property', required: false, options: [], sampleValue: '', extractionEnabled: false, extractionDescription: '', evidenceContext: 'current' })) };
  const validation = await validateSaleDeedTemplate(adapted, 'sale-structured-pilot.docx', undefined, fieldContract);
  if (!validation.valid) throw Error('Sale pilot contract rejected: ' + validation.errors.join(' '));
  const adaptedHash = await sha256(adapted);
  return { source: { kind: 'custom', name: SALE_PILOT_VERSION, hash: adaptedHash, bytes: adapted, validation, fieldContract }, audit: { sourceHash, adaptedHash, retainedBindings: [...retained].sort((a,b) => norm(a).localeCompare(norm(b))), removedRegions: ['review appendix', 'party-capacity catalogue (record renderer owns selected identity)', 'floor instruction (property structure records)', 'property review labels', 'compound-wall instruction (optional row renderer)', 'plan/typing catalogue (existing append-registration-plans pipeline)'] } };
}

/** Candidate-only entry point: no defaults, saved data, publication or UI writes. */
export async function renderSaleTemplatePilot(bytes: Uint8Array, state: AppState, attachments: { plans?: { schedule: number; png: Uint8Array }[]; typingStamp?: { name: string; mobile: string; place?: string } } = {}, configure?: (schedules: import('./docx').ScheduleMerge[], source: DeedTemplateSource) => Promise<void>) {
  if (state.deedType && state.deedType !== 'Sale') throw Error('The Sale pilot accepts Sale drafts only.');
  const unique = (label: string, records: { id: string }[]) => {
    const ids = new Set<string>();
    for (const record of records) {
      if (!record.id || ids.has(record.id)) throw Error('Missing/duplicate ' + label + ' record ID.');
      ids.add(record.id);
    }
  };
  for (const side of ['executant', 'claimant'] as const) unique(side, partyRecords(state, side));
  unique('property', scheduleRecords(state));
  unique('attorney', state.saleAuthority?.attorneys || []);
  unique('payment', state.payments);
  for (const property of scheduleRecords(state)) {
    unique('title for ' + property.id, linkDocumentRecordsForSchedule(state, property.id));
    unique('structure for ' + property.id, state.structureDetailsBySchedule?.[property.id]?.rows || []);
  }
  const errors = [...saleAuthorityErrors(state), ...salePropertyErrors(state)];
  if (attachments.typingStamp && (!attachments.typingStamp.name.trim() || !isMobileNumber(attachments.typingStamp.mobile))) errors.push('Enter the name and a 10-digit mobile number for the Typed By stamp.');
  if (errors.length) throw Error(errors.join(' '));
  const { source, audit } = await prepareSaleTemplatePilot(bytes,state);
  if ([SALE_FINAL_HASH,SALE_V15_HASH,SALE_V16_HASH,...GROUPED_SALE_HASHES].includes(audit.sourceHash)) {
    const errors = scheduleRecords(state).flatMap((property, index) => linkDocumentRecordsForSchedule(state, property.id).flatMap(record => SALE_FINAL_OPTIONS.filter(option => record.values.linkOption === option.id || ((!record.values.linkOption || record.values.linkOption === 'linkDoc') && option.fields.some(field => !!record.values[field.id]))).flatMap(option => saleFinalRecordErrors({...record.values,linkOption:option.id}).map(error => 'Schedule '+(index+1)+': '+error))));
    if (errors.length) throw Error(errors.join(' '));
  }
  const values = mergeValues(state), schedules = scheduleMergesFor(state);
  values['Sale Final v14'] = String([SALE_FINAL_HASH,SALE_V15_HASH,SALE_V16_HASH,...GROUPED_SALE_HASHES].includes(audit.sourceHash));
  if([SALE_V15_HASH,SALE_V16_HASH,...GROUPED_SALE_HASHES].includes(audit.sourceHash)){
    values['Sale Source Exact']='true';
    for(const key of ['Sale Additional Parties','Sale Additional Party Roles'])values[key]=schedules[0]?.values[key]||'';
    values['Authority Holder Label']=(values['Authority Holder Label']||'').replace(/ OF$/,'');
    for(const schedule of schedules){
      schedule.values['Sale Source Exact']='true';
      const allocations=(shares:typeof schedule.vendorShares)=>(shares||[]).map(p=>'('+p.partyNumber+') '+p.name+' — '+p.percentage+'%'+(p.extentSqYards?' ('+p.extentSqYards+' Sq. Yards)':'')).join('; ');
      schedule.values['Optional Vendor Allocations']=allocations(schedule.vendorShares);
      schedule.values['Optional Vendee Allocations']=allocations(schedule.vendeeShares);if(schedule.titleValues)schedule.titleValues['Sale Source Exact']='true';
      for(const records of Object.values(schedule.saleFinalRecords||{}))for(const record of records)record['Sale Source Exact']='true';
      const shareActive=state.saleDocument==='undivided' && !!schedule.vendorShares?.length;
      const records=schedule.saleFinalRecords?.jointAcquisition||[];
      if(shareActive && !records.some(r=>['Other Original Joint Purchasers','Original Acquisition Extent','Historical Vendor Share','Historical Vendor Share Extent in Sq.yards'].every(k=>!!r[k]?.trim())))throw Error('Historical Joint Acquisition: enter Other Original Joint Purchasers, Original Acquisition Extent, Historical Vendor Share and Historical Vendor Share Extent for the selected property. Current sale percentages do not establish historical ownership.');
      if(!shareActive){if(schedule.saleFinalRecords)schedule.saleFinalRecords.jointAcquisition=[];for(const key of ['Other Original Joint Purchasers','Original Acquisition Extent','Historical Vendor Share','Historical Vendor Share Extent in Sq.yards'])if(schedule.titleValues)schedule.titleValues[key]='';}
    }
  }
  const placeName = (value: string | undefined, label: string) => value?.trim().replace(new RegExp('(?:\\s+' + label + ')+$', 'i'), '') || '';
  for (const schedule of schedules) for (const record of [schedule.values, schedule.titleValues].filter(Boolean) as Record<string,string>[]) {
    record.Village = placeName(record.Village, 'Village');
    record.Mandal = placeName(record.Mandal, 'Mandal');
  }
  if (!schedules.length) throw Error('Sale pilot requires a property.');
  if (values['Minor Representation Complete'] === 'false') throw Error(values['Minor Representation Errors'] || 'Complete minor representation details.');
  const rewrites = rewritesFor(state);
  if([SALE_V15_HASH,SALE_V16_HASH,...GROUPED_SALE_HASHES].includes(audit.sourceHash))for(const rewrite of rewrites)for(const record of rewrite.records||[])record['Sale Source Exact']='true';
  for (const record of [values, ...rewrites.flatMap(rewrite => rewrite.records || [])]) {
    for (const key of Object.keys(record)) {
      const component = /^(?:Executant|Claimant|Principal|Attorney) (Village|Mandal)$/i.exec(key);
      if (component) record[key] = placeName(record[key], component[1]);
    }
  }
  if (configure) await configure(schedules, source);
  const result = await fillSaleDeed(values, schedules[0].variant, rewrites, schedules, source);
  if (result.unmapped.length) throw Error('Unresolved Sale pilot fields: ' + result.unmapped.join(', '));
  const output = await readZip(new Uint8Array(await result.blob.arrayBuffer()));
  const doc = output.find(e => e.name === 'word/document.xml')!;
  doc.data = new TextEncoder().encode(removeSourceTypingStamp(new TextDecoder().decode(doc.data)));
  result.blob = new Blob([await writeZip(output) as any], { type: result.blob.type });
  result.blob = await appendRegistrationPlans(result.blob, attachments.plans || [], attachments.typingStamp);
  return { result, audit, candidateVersion: SALE_PILOT_VERSION, defaultsActivated: false as const };
}
