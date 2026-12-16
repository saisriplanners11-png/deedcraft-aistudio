import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
const rt=await loadTemplateRuntime();
const dir='tmp/sale-v14-verification/run-'+Date.now(); await mkdir(dir,{recursive:true});
const report={template:'sale-deed-v14',outputDirectory:dir,cases:[],negativeChecks:[]};
const record=(id,values)=>({id,values,docNames:[]});
export function historyRecords(tag='ONE') { return [
 record('current-'+tag,{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:'CURRENT-'+tag,linkDocDate:'2020-01-02',linkSro:'Current Office '+tag,linkSroCode:'CUR-'+tag}),
 record('previous-'+tag,{linkOption:'previousRegisteredDeed',previousLinkDocType:'Gift Deed',previousLinkDocNo:'PREVIOUS-'+tag,previousLinkDocDate:'2015-03-04',previousLinkSro:'Previous Office '+tag,previousLinkSroCode:'PRE-'+tag}),
 record('earlier-'+tag,{linkOption:'earlierRegisteredDeed',earlierLinkDocType:'Sale Deed',earlierLinkDocNo:'EARLIER-'+tag,earlierLinkDocDate:'2010-05-06',earlierLinkSro:'Earlier Office '+tag,earlierLinkSroCode:'EAR-'+tag}),
 record('joint-'+tag,{linkOption:'jointAcquisition',otherOriginalJointPurchasers:'Original Co Owner '+tag,originalAcquisitionExtent:'400',historicalVendorShare:'one half',historicalVendorShareExtent:'200'}),
 record('rera-'+tag,{linkOption:'rera',reraRegistrationNo:'RERA-'+tag,reraRegistrationDate:'2021-07-08'}),
]; }
const sample=id=>({...rt.sampleState(id),deedType:'Sale'});
async function check(id,state,verify=()=>{}) {
 const before=JSON.stringify(state);
 const snapshot={state,instrumentId:'sale',variantId:rt.saleVariant(state.saleDocument),snapshotHash:id,values:rt.mergeValues(state),schedules:rt.scheduleMergesFor(state),rewrites:rt.rewritesFor(state),unresolvedWarnings:[]};
 const compiled=rt.compileDeed(snapshot);compiled.templateVersionId='sale-deed-v14';const out=await rt.renderArtifact(compiled,'docx');
 assert.equal(out.manifest.templateVersionId,'sale-deed-v14');
 assert.equal(out.manifest.preservationVersion,'2026-12-16.1');
 assert.equal(JSON.stringify(state),before,'generation mutated saved state');
 assert.deepEqual(out.result.unmapped,[]);
 const bytes=new Uint8Array(await out.result.blob.arrayBuffer()),text=await rt.docxToText(bytes);
 const document=(await rt.readZip(bytes)).find(part=>part.name==='word/document.xml');
 assert.doesNotMatch(new TextDecoder().decode(document.data),/<\/w:tbl>\s*<\/w:tc>/,'nested table must end with a paragraph to open in Word');
 assert.doesNotMatch(text,/<[^<>]+>|CURRENT TEMPLATE REVIEW|PROPERTY SCHEDULE:|undefined|NaN|₹\s*\/-|conveies|bearing H\.No\.3-3 bearing H\.No\.3-3/);
 assert.equal((text.match(/^SALE DEED$/gm)||[]).length,1);
 assert.match(text,/DECLARATION/);assert.match(text,/SCHEDULE OF PROPERTY/);
 assert.match(text,/The schedule property is not the assigned property\./);
 assert.match(text,/The Plan of schedule property is annexed hereto\./);
 assert.equal((text.match(/Amount of ₹/g)||[]).length,state.payments.filter(p=>Number(p.amount)>0).length,'unused or missing payments');
 if(state.saleDocument!=='ordinary')assert.doesNotMatch(text,/SAMPLE ATTORNEY\s*\((?:for|representing)/i);
 verify(text,out);
 await writeFile(dir+'/'+id+'.docx',bytes);await writeFile(dir+'/'+id+'.txt',text);
 report.cases.push({id,passed:true,sha256:createHash('sha256').update(bytes).digest('hex')});
}
for(const [id] of rt.saleMatrixCases){
 const s=sample(id);await check(id+'-empty',s,t=>assert.doesNotMatch(t,/Previous Registered Deed:|Earlier Registered Deed:|Rera Registration Details:|AFTER THE vendor|TO AVOID/));
 s.linkRecordsBySchedule={primary:historyRecords()};
 await check(id+'-history',s,t=>{
  for(const value of ['CURRENT-ONE','PREVIOUS-ONE','EARLIER-ONE','RERA-ONE','Original Co Owner ONE','one half','04-03-2015','06-05-2010','08-07-2021'])assert(t.includes(value),id+': '+value);
  assert.match(t,/Previous Registered Deed:[^\n]*PREVIOUS-ONE[^\n]*Previous Office One[^\n]*PRE-ONE/);
  assert.match(t,/WHEREAS Original Co Owner ONE and the Vendor have jointly purchased/);
 });
}
for(const mode of ['ordinary','gpa','agpa'])for(const category of ['Commercial','Agricultural land']) {
 const s=sample(mode+(category==='Commercial'?'-house-finished':'-plot'));s.category=category;s.linkRecordsBySchedule={primary:historyRecords()};
 await check(mode+'-'+(category==='Commercial'?'commercial':'agricultural'),s,t=>{assert.match(t,/PREVIOUS-ONE/);assert.match(t,/RERA-ONE/);});
}
const repeated=sample('ordinary-plot');repeated.linkRecordsBySchedule={primary:[...historyRecords(),...historyRecords('TWO')]};
await check('repeated-history',repeated,t=>{
 for(const tag of ['ONE','TWO'])for(const prefix of ['CURRENT','PREVIOUS','EARLIER','RERA'])assert.equal(t.split(prefix+'-'+tag).length-1,1,prefix+'-'+tag);
 assert.equal((t.match(/jointly purchased below shown/g)||[]).length,2);
 assert.match(t,/PREVIOUS-ONE[^\n]*PRE-ONE/);assert.match(t,/PREVIOUS-TWO[^\n]*PRE-TWO/);
});
for(const role of ['Confirming Party','Consenting Party','Legal Heir'])for(const side of ['executant','claimant']){
 const s=sample('ordinary-flat-semi');s.form[side+'PartyType']=role;
 await check(side+'-'+role.replaceAll(' ','-'),s,t=>{const clause=t.split('\n').find(l=>/TO AVOID/.test(l));assert(clause);assert(clause.includes(role+' identified herein has'));assert.doesNotMatch(clause,/Party\/ies|and\/or/);});
}
const mixed=sample('multiple');mixed.linkRecordsBySchedule={primary:historyRecords(),'property-2':historyRecords('SECOND')};
await check('mixed-schedules',mixed,t=>{
 const a=t.indexOf('FLOW OF TITLE & LINK DEED DETAILS - SCHEDULE 1'),b=t.indexOf('FLOW OF TITLE & LINK DEED DETAILS - SCHEDULE 2');
 assert(a>=0&&b>a);assert(t.slice(a,b).includes('PREVIOUS-ONE'));assert(!t.slice(a,b).includes('PREVIOUS-SECOND'));
 assert.match(t,/PREVIOUS-SECOND/);assert.doesNotMatch(t,/50%/);assert.match(t,/800/);assert.match(t,/600/);
});
for(const mode of rt.MODES.map(x=>x.key)){
 const s=sample('ordinary-plot');s.payments=[{...rt.newPayment(mode),amount:'1500000',date:'2026-10-13',refNo:'PAYMENT-'+mode,bank:'SAMPLE BANK',branch:'SAMPLE BRANCH'}];
 await check('payment-'+mode,s,t=>assert.match(t,/15,00,000/));
}
const embedded=sample('ordinary-plot');const h=historyRecords();embedded.linkRecordsBySchedule={primary:[record('single-upload',Object.assign({},...h.map(r=>r.values),{linkOption:'linkDoc'}))]};
await check('single-link-upload-history',embedded,t=>{for(const value of ['CURRENT-ONE','PREVIOUS-ONE','EARLIER-ONE','RERA-ONE'])assert(t.includes(value));});
for(const [id,values] of [['missing-previous-number',{linkOption:'previousRegisteredDeed',previousLinkDocType:'Sale Deed'}],['invalid-rera-date',{linkOption:'rera',reraRegistrationNo:'CERT',reraRegistrationDate:'2026-02-30'}],['unpaired-history',{linkOption:'jointAcquisition',historicalVendorShare:'half'}]]){
 const s=sample('ordinary-plot');s.linkRecordsBySchedule={primary:[record(id,values)]};await assert.rejects(()=>rt.renderStructuredRelease(s,'sale-deed-v14'),/Schedule 1:/);report.negativeChecks.push(id);
}
const original=new Uint8Array(await readFile('structured-templates/sale-deed-v14.docx'));
assert.equal(createHash('sha256').update(original).digest('hex'),'e007d5376175d9d380c3c82239b03650969a51efcd1890b4a06c89310913f96e');
const tampered=original.slice();tampered[10]^=1;await assert.rejects(()=>rt.prepareSaleTemplatePilot(tampered),/hash mismatch/);
report.negativeChecks.push('tampered-source');
const legacy=new Uint8Array(await readFile('structured-templates/sale-deed-v13.docx'));
await assert.rejects(()=>rt.renderSaleTemplatePilot(legacy,embedded),/would omit/);
report.negativeChecks.push('old-custom-source-cannot-drop-new-facts');
await writeFile(dir+'/report.json',JSON.stringify(report,null,2));
await writeFile('tmp/sale-v14-verification/latest.json',JSON.stringify(report,null,2));
console.log('PASS Sale v14: '+report.cases.length+' download cases; '+report.negativeChecks.length+' negative cases.');
