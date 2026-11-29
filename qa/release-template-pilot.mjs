import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
import {enclosureFixture} from './repeated-enclosures-fixtures.mjs';
const rt=await loadTemplateRuntime();
const bytes=new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Release Deed - Structured Template - New Additions Highlighted.docx'));
const dir='tmp/release-template-pilot/run-'+Date.now();await mkdir(dir,{recursive:true});
const prepared=await rt.prepareReleaseTemplatePilot(bytes);assert(prepared.source.validation.valid);
await writeFile(dir+'/candidate-source.docx',prepared.source.bytes);
const report={candidateVersion:rt.RELEASE_PILOT_VERSION,sourceHash:rt.RELEASE_PILOT_SOURCE_HASH,outputDirectory:dir,defaultsActivated:false,sourceAudit:prepared.audit,cases:[],negativeChecks:[]};
const make=(property='plot',family=false)=>{
 const s=rt.sampleState('ordinary-'+property);s.deedType='Release';s.draft=family?'Family Release':'Co-owner Release';
 Object.assign(s.form,{totalPropertyValue:'3000000',consid:'1500000',executantGender:'Male',claimantGender:'Female',nearAdjacent:'near'});
 s.releaseData={releasedBySchedule:{primary:{primary:'1/3'}},relationships:family?[{id:'family-primary',releasorId:'primary',releaseeId:'primary',wording:'brother'}]:[]};
 return s;
};
async function check(id,state,verify=()=>{},attachments){
 if(process.env.RELEASE_PILOT_CASE && id!==process.env.RELEASE_PILOT_CASE)return;
 const before=JSON.stringify(state),out=await rt.renderReleaseTemplatePilot(bytes,state,attachments);
 assert.equal(JSON.stringify(state),before,id+': saved state mutated');assert.equal(out.defaultsActivated,false);
 const output=new Uint8Array(await out.result.blob.arrayBuffer()),text=await rt.docxToText(output);
 const entries=await rt.readZip(output),xml=new TextDecoder().decode(entries.find(e=>e.name==='word/document.xml').data);
 assert.deepEqual(out.result.unmapped,[],id);assert.doesNotMatch(text,/<[^<>]+>|CURRENT TEMPLATE REVIEW|PROPERTY SCHEDULE:|OPTIONAL COMPOUND|undefined|NaN|Vendor\/s|Vendee\/s/,id);
 assert.equal((text.match(/^DECLARATION$/gm)||[]).length,1,id);
 assert.equal((text.match(/^RELEASE DEED /gm)||[]).length,1,id);
 assert.doesNotMatch(xml,/<w:highlight\b|<w:shd\b/,id+': review marks');
 const signatures=text.slice(text.search(/SIGNATURES? OF THE RELEASOR/));
 assert.match(signatures,/SIGNATURES? OF THE RELEASORS?/);assert.match(signatures,/SIGNATURES? OF THE RELEASEES?/);
 assert.match(signatures,/WITNESSES[^\n]*\n1\.\n2\./);
 for(const person of [state.form.executantName,state.form.claimantName,...state.additionalExecutants.map(p=>p.values.executantName),...state.additionalClaimants.map(p=>p.values.claimantName)].filter(Boolean))assert(!signatures.toLowerCase().includes(person.toLowerCase()),id+': names in signature area');
 verify(text,xml);await writeFile(dir+'/'+id+'.docx',output);await writeFile(dir+'/'+id+'.txt',text);report.cases.push({id,passed:true,sha256:createHash('sha256').update(output).digest('hex')});
}
for(const family of [false,true])for(const property of ['plot','open','part','dismantled','house-finished','house-semi','flat-finished','flat-semi']) {
 const s=make(property,family);await check((family?'family-':'co-owner-')+property,s,text=>{
  assert.match(text,family?/RELEASE DEED BETWEEN FAMILY MEMBERS/:/RELEASE DEED BETWEEN CO-OWNERS/);
  assert.match(text,/1\/3/);assert.match(text,/30,00,000/);assert.match(text,/15,00,000/);
  assert.equal((text.match(/The Plan of schedule property is annexed hereto\./g)||[]).length,1);
  assert.equal((text.match(/The schedule property is not the assigned property\./g)||[]).length,1);
  if(property.startsWith('house-')){assert.match(text,/800/);assert.match(text,/600/);assert.match(text,/266\.67/);assert.match(text,/200\.00/);}
  if(property.startsWith('flat-')){assert.match(text,/10\.00/);assert.match(text,/333\.33/);assert.match(text,/25\.00/);const release=text.split('\n').filter(p=>/HAS RELEASED/.test(p)).join('\n');assert.doesNotMatch(release,/Ground Floor|First Floor/);}
 });
}
const partial=make();partial.additionalExecutants=[{id:'seller-2',docNames:[],values:{...partial.form,executantName:'SECOND RELEASOR'}}];
await check('partial-rights',partial,text=>{assert.match(text,/Sample Vendor HAS RELEASED HIS UNDIVIDED 1\/3/);assert.doesNotMatch(text,/SECOND RELEASOR HAS RELEASED|Value of Releasors 1\/3|undefined|NaN/);});
const blank=make();blank.releaseData={};await check('blank-rights',blank,text=>{assert.match(text,/total area of 200 square yards/);assert.doesNotMatch(text,/HAS RELEASED|The details are: an area|UNDIVIDED/);});
const multi=make();multi.additionalExecutants=[{id:'seller-2',docNames:[],values:{...multi.form,executantName:'SECOND RELEASOR'}}];multi.additionalClaimants=[{id:'buyer-2',docNames:[],values:{...multi.form,claimantName:'SECOND RELEASEE'}}];multi.additionalSchedules=[{id:'property-2',category:'Vacant Plot',unit:'Sq. Yards',docNames:[],values:{...multi.form,extentSqYards:'360',plotNo:'SECOND-PLOT',surveyNo:'SECOND-SURVEY'}}];
multi.releaseData={releasedBySchedule:{primary:{primary:'1/3','seller-2':'1/6'},'property-2':{primary:'25%','seller-2':''}},allocatedBySchedule:{primary:{primary:'1/4','buyer-2':'1/4'}}};
multi.linkRecordsBySchedule=Object.fromEntries(['primary','property-2'].map(scope=>[scope,[1,2].flatMap(n=>enclosureFixture(scope,n))]));
await check('multiple-records',multi,text=>{for(const scope of ['primary','property-2'])for(const n of [1,2])for(const prefix of ['TITLE','RECT','SUPP','VLT','LAYOUT','APP','PROC','PASSBOOK','KHATA','NALA','RECEIPT','PERMIT'])assert(text.includes(`${prefix}-${scope}-${n}`),prefix+' '+scope+' '+n);assert.match(text,/SECOND-PLOT/);assert.match(text,/90\.00/);assert.match(text,/received share 1\/4/);});
const family=make('plot',true);family.form.executantName='miXeD Releasor';family.form.executantRelativeName='Mixed PARENT';family.form.claimantName='miXeD Releasee';
await check('family-entered-case',family,text=>{assert.match(text,/miXeD Releasor, S\/O Mixed PARENT/);assert.match(text,/miXeD Releasee,/);assert.match(text,/Mixed Releasor is brother of Mixed Releasee/);});
const sparse=make();Object.assign(sparse.form,{executantHNo:'',executantLocality:'Only Locality',executantVillage:'',executantMandal:'',executantDistrict:'',executantState:'',executantPinCode:'',plotNo:'',surveyNo:'',nearHNo:'',nearAdjacent:'',claimantAadhaar:'123456789012',claimantMobile:'9876543210'});
await check('sparse',sparse,text=>{assert.match(text,/R\/o Only Locality/);assert.match(text,/1234 5678 9012/);assert.match(text,/98765 43210/);assert.doesNotMatch(text,/,\s*,/);});
const entity=make();Object.assign(entity.form,{executantPartyType:'Company',executantEntityName:'RELEASE COMPANY',executantEntityAddress:'Registered Office, City',executantCompanyCin:'RELEASE-CIN'});
await check('entity',entity,text=>{assert.match(text,/RELEASE COMPANY/);assert.match(text,/RELEASE-CIN/);assert.doesNotMatch(text,/Registered Office[^\n]*Registered Office/i);});
const inactiveGuardian=make();Object.assign(inactiveGuardian.form,{executantPartyType:'Company',executantEntityName:'INACTIVE GUARDIAN COMPANY',executantEntityAddress:'OFFICE',executantGuardianOccupation:'INACTIVE OCCUPATION',executantGuardianPan:'INACTIVE-PAN'});await check('entity-inactive-guardian',inactiveGuardian,text=>{assert.match(text,/INACTIVE GUARDIAN COMPANY/);assert.doesNotMatch(text,/INACTIVE OCCUPATION|INACTIVE-PAN/);});
const guardian=make();Object.assign(guardian.form,{claimantPartyType:'Guardian',claimantName:'ADULT GUARDIAN',claimantGender:'Male',claimantDob:'1980-01-01',claimantAadhaar:'444455556666',claimantGuardianRelationship:'Father',claimantWardName:'WARD CHILD',claimantWardDob:'2016-08-04',claimantWardGender:'Female',claimantWardRelation:'D/O',claimantWardRelativeName:'CHILD PARENT',claimantWardAadhaar:'777788889999',claimantWardHNo:'CHILD-HOUSE'});
await check('guardian',guardian,text=>{assert.match(text,/WARD CHILD/);assert.match(text,/ADULT GUARDIAN/);assert.match(text,/7777 8888 9999/);});
const floors=make('house-finished');floors.structureDetailsBySchedule.primary.rows=floors.structureDetailsBySchedule.primary.rows.map((row,n)=>({...row,structureType:'Other / Custom Structure',customStructureType:n?'Tin Roof Custom':'RCC Roof Custom'}));
await check('mixed-floor-roofs',floors,(text,xml)=>{assert.match(text,/Ground Floor: RCC Roof Custom 800 square feets/);assert.match(text,/First Floor: Tin Roof Custom 600 square feets/);assert.match(text,/Ground Floor: RCC Roof Custom 266\.67 square feets/);assert.match(text,/First Floor: Tin Roof Custom 200\.00 square feets/);assert.doesNotMatch(text,/First Floor: RCC Roof Custom/);const rows=[...xml.matchAll(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g)].map(([row])=>row.replace(/<[^>]+>/g,''));assert(rows.some(row=>/In Ground Floor/.test(row)&&/RCC Roof Custom 266\.67/.test(row)));assert(rows.some(row=>/In First Floor/.test(row)&&/Tin Roof Custom 200\.00/.test(row)));assert(!rows.some(row=>/In First Floor/.test(row)&&/RCC Roof Custom/.test(row)));});
const payments=make();payments.payments=['rtgs','cheque','dd','upi','cash','housing-loan','through-bank'].map((mode,n)=>({...rt.newPayment(mode),amount:'100',refNo:'PAY-REF-'+n,bank:'PAY-BANK-'+n,branch:'PAY-BRANCH-'+n,date:n%2?'2026-02-03':'',payer:'SAMPLE PURCHASER',payee:'SAMPLE VENDOR'}));
await check('payment-records',payments,text=>{for(const n of [0,1,2,3,5])assert(text.includes('PAY-REF-'+n));assert.match(text,/PAY-BRANCH-5 Branch/i);assert.doesNotMatch(text,/dated:\s*[,.]|Vendor\/s|Vendee\/s/);});
const pairs=make('part');pairs.form.housePtinPairs=JSON.stringify([{id:'pair-1',houseNo:'PAIR-HOUSE-1',ptin:'PAIR-PTIN-1'},{id:'pair-2',houseNo:'PAIR-HOUSE-2',ptin:'PAIR-PTIN-2'},{id:'unpaired',houseNo:'UNPAIRED-HOUSE',ptin:''}]);
await check('assessment-pairs',pairs,text=>{const point=text.split('\n').find(p=>p.includes('Tax/Assessment & Identification Particulars:'));assert(point,'identification recital');for(const n of [1,2])assert(point.includes(`PAIR-PTIN-${n} bearing H.No.PAIR-HOUSE-${n}`));assert.equal((point.match(/PAIR-HOUSE-1/g)||[]).length,1);assert.equal((point.match(/PAIR-HOUSE-2/g)||[]).length,1);assert(point.includes('UNPAIRED-HOUSE'));});
const boundary=make();boundary.form.boundaryNorth='Village Village, , Road';await check('boundary-verbatim',boundary,text=>assert(text.includes('Village Village, , Road')));
const jurisdiction=make();jurisdiction.form.village='';jurisdiction.form.localAuthorityType='Gram Panchayat';await check('blank-jurisdiction',jurisdiction,text=>{const schedule=text.slice(text.indexOf('THE DETAILS OF TOTAL PROPERTY'));assert.doesNotMatch(schedule,/Gram Panchayat\s*,\s*(?:Registration|and bounded|[,.])/i);assert.doesNotMatch(schedule,/Competent Local Authority/);});
const office=make();office.form.localAuthorityType='Gram Panchayat';office.form.village='Sample Village';await check('jurisdiction-place',office,text=>{assert.match(text,/Gram Panchayat, Sample Village/);assert.doesNotMatch(text,/Gram Panchayat, Sample[,\.]/);assert.doesNotMatch(text,/Village Village/);});
for(const [margin,count,twips] of [['100','1','8352'],['100','3','8352'],['50','2','8640'],['None','3','1080']]){const s=make();Object.assign(s.form,{stampPaperMargin:margin,stampPaperCount:count});await check('stamp-'+margin+'-'+count,s,(_text,xml)=>{const margins=[...xml.matchAll(/<w:pgMar\b[^>]*w:top="(\d+)"/g)].map(m=>m[1]);assert.equal(margins[0],twips);if(margin!=='None')assert.deepEqual(margins.slice(0,Number(count)),Array(Number(count)).fill(twips));assert(margins.slice(Number(count)).every(v=>v==='1080'));});}
async function reject(id,state,pattern){await assert.rejects(()=>rt.renderReleaseTemplatePilot(bytes,state),pattern);report.negativeChecks.push(id);}
await assert.rejects(()=>rt.prepareReleaseTemplatePilot(bytes.slice(1)),/hash mismatch/);report.negativeChecks.push('tampered-source');
const noRelationship=make('plot',true);noRelationship.releaseData.relationships=[];await reject('missing-family-relationship',noRelationship,/relationship/i);
const invalid=make();invalid.releaseData.releasedBySchedule.primary.primary='4/3';await reject('invalid-rights',invalid,/share/i);
const unpaid=make();unpaid.form.consid='0';unpaid.payments=[];await reject('unpaid-branch',unpaid,/consideration/i);
const duplicate=make();duplicate.additionalExecutants=[{id:'primary',docNames:[],values:{...duplicate.form}}];await reject('duplicate-party-id',duplicate,/duplicate/i);
const unsupportedEntity=make();Object.assign(unsupportedEntity.form,{executantPartyType:'Company',executantEntityName:'CONTACT COMPANY',executantEntityAddress:'OFFICE',executantEntityEmail:'entered@example.test',executantEntityMobile:'9876543210'});await reject('unsupported-active-entity-contact',unsupportedEntity,/entity|company|email|mobile|unsupported/i);
const minorReleasor=make();Object.assign(minorReleasor.form,{executantPartyType:'Minor',executantName:'MINOR RELEASOR',executantDob:'2016-02-03',executantGuardianName:'ACTIVE GUARDIAN',executantGuardianRelationship:'Father',executantGuardianDob:'1980-01-01',executantGuardianAadhaar:'123456789012',executantGuardianOccupation:'Business',executantGuardianPan:'ABCDE1234F',executantCourtName:'Test Court',executantCourtOrderNo:'ORDER-1',executantCourtOrderDate:'2026-01-02',executantCourtOrderPermitsExecution:'Yes'});await reject('unsupported-active-minor-guardian-fields',minorReleasor,/guardian|occupation|pan|unsupported/i);
await mkdir('notes/staged-template-migration/stage-3',{recursive:true});await writeFile(process.env.RELEASE_PILOT_CASE?dir+'/targeted-validation.json':'notes/staged-template-migration/stage-3/validation.json',JSON.stringify(report,null,2));
console.log('PASS: '+report.cases.length+' Release candidate cases and '+report.negativeChecks.length+' rejection checks; no default or saved-data changes.');
