import {assertMigrationBaseline} from './migration-baseline.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
const rt=await loadTemplateRuntime(),inventory=JSON.parse(await readFile('notes/staged-template-migration/stage-0/inventory.json','utf8'));
const catalog=rt.structuredSavedFieldCatalog(),aliases=catalog.bindings,norm=s=>s.replace(/\s+/g,' ').trim().toLowerCase(),byName=new Map(Object.entries(aliases).map(([k,v])=>[norm(k),v]));
const rows=[];
for(const source of inventory.templates){
 const boundary=source.paragraphs.find(p=>p.text==='CURRENT TEMPLATE REVIEW CONTROLS - DO NOT PRINT')?.index??Infinity;
 for(const token of source.tokens){
  const occurrences=source.paragraphs.filter(p=>p.text.includes('<'+token+'>')).map(p=>p.index);
  const reviewOnly=occurrences.length&&occurrences.every(p=>p>=boundary);
  const binding=byName.get(norm(token));
  const structural = /^(?:IF\b|ELSE\b|END\b|REPEAT\b|ENTITY REGISTRATION ALTERNATIVES\b|ALTERNATIVE\b|ORGANISATION\b|OTHER RECIPIENT:|FAMILY RELEASE:)/i.test(token)
    || /^(?:COMPANY|FIRM \/ LLP|SOCIETY \/ ASSOCIATION \/ TRUST|OTHERS \/ HUF|WITHOUT POSSESSION)$/i.test(token.trim())
    || /^OPTIONAL\b/i.test(token) && !/^Optional (?:Vendor|Vendee) Allocations$/i.test(token.trim())
    || /^(?:MINOR|WHOLE PROPERTY FLOOR DETAILS|RELEASED FLOOR DETAILS)\b.*(?:REPEAT|GUARDIAN|COURT)/i.test(token);
  const classification=reviewOnly?'review-only':structural?'control-requires-deed-adapter':binding?'saved-field-alias':'derived-or-scoped-binding-required';
  const scoped=/^(principal|attorney|guardian|minor|representative|entity|firm|society|other|court|typed by)\b/i.exec(token.trim());
  const targetScope=scoped?({firm:'entity',society:'entity',other:'entity','typed by':'typedBy'}[scoped[1].toLowerCase()]||scoped[1].toLowerCase()):/amount|cheque|utr|dd no|transaction id|housing loan/i.test(token)?'payment-or-transaction':/floor|house|structure|plinth|land extent/i.test(token)?'property-or-structure':/share|shared/i.test(token)?'allocation':/authority|g\.p\.a|represented principals/i.test(token)?'authority':'deed-specific';
  rows.push({template:source.file,token,occurrences,classification,requiredAdapterScope:classification==='derived-or-scoped-binding-required'?targetScope:undefined,binding:classification==='saved-field-alias'?binding:undefined,status:classification==='saved-field-alias'||classification==='review-only'?'classified':'explicit implementation blocker; do not substitute silently'});
 }
}
await mkdir('notes/staged-template-migration/stage-1',{recursive:true});await writeFile('notes/staged-template-migration/stage-1/token-classification.json',JSON.stringify({contractVersion:1,ambiguousSavedAliases:catalog.conflicts,rows},null,2));
console.log('Classified '+rows.length+' template/token pairs.');
const counts={};for(const row of rows)counts[row.classification]=(counts[row.classification]||0)+1;console.log(counts);

assert(rows.length>0);assert(rows.every(row=>row.classification&&row.occurrences.length));
for(const file of ['legal-registry.ts','template.ts','template-library-families.ts','template-version-status.ts','source-draft.ts','saved-deeds.ts','deed-preservation.ts']){await assertMigrationBaseline(file,createHash('sha256').update(await readFile(file)).digest('hex'),inventory.applicationBaselineHashes[file]);}
console.log('PASS: every frozen source token classified; baseline and recorded Stage 9 transitions verified.');

for(const token of ['Company CIN','Minor Age','Whole Property Floor Area','Released Floor Details'])assert(rows.filter(r=>r.token===token).every(r=>r.classification!=='control-requires-deed-adapter'),token+': data field misclassified as control');
