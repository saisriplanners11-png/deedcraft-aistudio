import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
const rt=await loadTemplateRuntime();
const path='notes/staged-template-migration/stage-0/frozen/templates/Sale Deed - Structured Template - New Additions Highlighted.docx';
const bytes=new Uint8Array(await readFile(path));
// Never overwrite a sample that a reviewer or Word exporter may have open.
const dir='tmp/sale-template-pilot/run-'+Date.now();await mkdir(dir,{recursive:true});
const source=await rt.prepareSaleTemplatePilot(bytes);assert(source.source.validation.valid);
await writeFile(dir+'/candidate-source.docx',source.source.bytes);
const report={candidateVersion:rt.SALE_PILOT_VERSION,sourceHash:rt.SALE_PILOT_SOURCE_HASH,outputDirectory:dir,defaultsActivated:false,sourceAudit:source.audit,cases:[]};
async function check(id,state,verify=()=>{}){
 const before=JSON.stringify(state),out=await rt.renderSaleTemplatePilot(bytes,state);
 assert.equal(JSON.stringify(state),before,id+': saved data mutated');
 const output=new Uint8Array(await out.result.blob.arrayBuffer()),text=await rt.docxToText(output);
 assert.deepEqual(out.result.unmapped,[],id);assert.doesNotMatch(text,/<[^<>]+>|CURRENT TEMPLATE REVIEW|PROPERTY SCHEDULE:|OPTIONAL COMPOUND|Typed By:/,id);
 assert.equal((text.match(/^SALE DEED$/gm)||[]).length,1,id+': one opening');
 assert.equal((text.match(/^DECLARATION$/gm)||[]).length,1,id);
 assert.match(text,/SIGNATURES? OF THE VENDORS?/);assert.match(text,/SIGNATURES? OF THE VENDEES?/);
 const entries=await rt.readZip(output),xml=new TextDecoder().decode(entries.find(e=>e.name==='word/document.xml').data);
 assert.doesNotMatch(xml,/<w:highlight\b|<w:shd\b/,id+': review highlights');
 verify(text,xml);await writeFile(dir+'/'+id+'.docx',output);report.cases.push({id,sha256:createHash('sha256').update(output).digest('hex'),passed:true});
}
for(const [id] of process.env.SALE_PILOT_EXTRA_ONLY ? [] : rt.saleMatrixCases) await check(id,rt.sampleState(id),(text)=>{
 if(id.startsWith('ordinary'))assert.doesNotMatch(text,/HOLDER OF|AUTH-42/);
 else {assert.match(text,/AUTH-42/);assert.match(text,/HOLDER OF/);assert.match(text,/SAMPLE ATTORNEY/);}
 if(id.includes('house-')){assert.match(text,/800/);assert.match(text,/600/);assert.match(text,/1400/);}
 assert.doesNotMatch(text,/Village Village|Mandal Mandal/);
});
const multi=rt.sampleState('multiple');multi.additionalSchedules[0].values.houseStage='Finished';await check('multiple',multi,text=>{assert.match(text,/SECOND SAMPLE VENDOR/);assert.match(text,/SCHEDULE OF PROPERTY - 2/);assert.match(text,/50%/);});
const sparse=rt.sampleState('ordinary-plot');Object.assign(sparse.form,{executantHNo:'',executantLocality:'Only Locality',executantVillage:'',executantMandal:'',executantDistrict:'',executantState:'',executantPinCode:'',plotNo:'',surveyNo:'',nearHNo:'',nearAdjacent:'',claimantAadhaar:'123456789012',claimantMobile:'9876543210'});
await check('sparse',sparse,text=>{assert.match(text,/R\/o Only Locality/);assert.match(text,/1234 5678 9012/);assert.match(text,/98765 43210/);});
const entity=rt.sampleState('entity');await check('entity',entity,text=>{assert.match(text,/SAMPLE COMPANY/);assert.match(text,/SAMPLE-CIN/);});
const mixed=rt.sampleState('ordinary-plot');Object.assign(mixed.form,{executantName:'miXeD Seller',executantRelativeName:'Mixed PARENT',claimantName:'miXeD Buyer'});
await check('entered-case',mixed,text=>{assert.match(text,/miXeD Seller, S\/O Mixed PARENT/);assert.match(text,/miXeD Buyer,/);assert.match(text,/namely Mixed Buyer/);});
const guardian=rt.sampleState('ordinary-plot');Object.assign(guardian.form,{claimantPartyType:'Guardian',claimantName:'ADULT GUARDIAN',claimantGender:'Male',claimantDob:'1980-01-01',claimantAadhaar:'444455556666',claimantGuardianRelationship:'Father',claimantWardName:'WARD CHILD',claimantWardDob:'2016-08-04',claimantWardGender:'Female',claimantWardRelation:'D/O',claimantWardRelativeName:'CHILD PARENT',claimantWardAadhaar:'777788889999',claimantWardHNo:'CHILD-HOUSE'});
await check('guardian',guardian,text=>{assert.match(text,/WARD CHILD/);assert.match(text,/ADULT GUARDIAN/);assert.match(text,/7777 8888 9999/);});
const flat=rt.sampleState('ordinary-flat-finished');Object.assign(flat.form,{developmentDocNo:'DEV-ONLY',developmentDocDate:'2025-02-03',developmentSro:'Development Office',developmentSroCode:'DEV-CODE',supplementalDocNo:'SUP-ONLY',supplementalDocDate:'2025-04-05',supplementalSro:'Supplement Office',supplementalSroCode:'SUP-CODE'});
await check('flat-agreements',flat,text=>{assert.match(text,/DEV-ONLY/);assert.match(text,/03-02-2025/);assert.match(text,/SUP-ONLY/);assert.match(text,/05-04-2025/);assert.doesNotMatch(text,/SUP-ONLY[\s\S]{0,20}03-02-2025/);});
const records=rt.sampleState('ordinary-plot');records.payments=[{...rt.newPayment('rtgs'),amount:'700000',refNo:'UTR-FIRST',date:'2026-01-02'},{...rt.newPayment('rtgs'),amount:'800000',refNo:'UTR-SECOND',date:'2026-03-04'}];
records.linkRecordsBySchedule={primary:[{id:'title-one',docNames:[],values:{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:'TITLE-FIRST',linkDocDate:'2020-02-03',linkSro:'First Office',linkSroCode:'111'}},{id:'title-two',docNames:[],values:{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:'TITLE-SECOND',linkDocDate:'2021-04-05',linkSro:'Second Office',linkSroCode:'222'}}]};
await check('repeated-records',records,text=>{for(const v of ['UTR-FIRST','UTR-SECOND','TITLE-FIRST','TITLE-SECOND','03-02-2020','05-04-2021'])assert(text.includes(v),v);assert.match(text,/UTR-FIRST[^\n]*02-01-2026/);assert.match(text,/UTR-SECOND[^\n]*04-03-2026/);});
for(const count of ['1','3']) {const state=rt.sampleState('ordinary-plot');Object.assign(state.form,{stampPaperMargin:'100',stampPaperCount:count});await check('stamp-'+count,state,(_text,xml)=>{assert.match(xml,/w:top="8352"/);});}
await assert.rejects(()=>rt.prepareSaleTemplatePilot(bytes.slice(1)),/hash mismatch/);
const bad=rt.sampleState('gpa-plot');bad.saleAuthority.documentNo='';await assert.rejects(()=>rt.renderSaleTemplatePilot(bytes,bad),/document number/);
if(process.env.SALE_PILOT_EXTRA_ONLY)await writeFile(dir+'/extra-validation.json',JSON.stringify(report,null,2));
else await writeFile('notes/staged-template-migration/stage-2/validation.json',JSON.stringify(report,null,2));
console.log('PASS: '+report.cases.length+' Sale candidate cases; frozen hash and authority rejection; source/default/saved-data isolation.');
