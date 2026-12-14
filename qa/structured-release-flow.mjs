import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
const rt=await loadTemplateRuntime(),dir='tmp/structured-release/run-'+Date.now();await mkdir(dir,{recursive:true});
const report={releaseId:rt.STRUCTURED_RELEASE_ID,outputDirectory:dir,cases:[],negativeChecks:[]};
const make=(key,property='plot')=>{
 const s=rt.sampleState('ordinary-'+property);s.deedType='Sale';Object.assign(s.form,{executantPan:'ABCDE1234F',claimantPan:'PQRST5678L'});
 if(key==='release'){s.deedType='Release';s.draft='Co-owner Release';Object.assign(s.form,{totalPropertyValue:'3000000',consid:'1500000'});s.releaseData={releasedBySchedule:{primary:{primary:'1/3'}},relationships:[]};}
 if(key==='gift'||key==='municipal'){s.deedType='Gift';s.draft=key==='gift'?'Family Gift':'Municipal Gift';s.form.giftRelationship='daughter';}
 if(key==='gpa'){s.deedType='GPA/Power of Attorney';s.draft='General Power of Attorney';}
 if(key==='agreement'){s.deedType='Agreement of Sale Cum GPA';s.draft='With Possession';}
 if(key==='bank'||key==='person'){s.deedType='Deed Of Reconvayance';s.draft='MORTGAGE DEED (PERSON TO PERSON and bank to person)';Object.assign(s.form,{bankName:'SAMPLE BANK',bankBranch:'Central',officialDesignation:'Manager',mortgagePartyMode:key==='bank'?'bank-to-person':'person-to-person',interestAmount:'25.05'});s.linkRecordsBySchedule={primary:[{id:'mortgage-1',docNames:[],values:{linkOption:'linkDoc',linkDocNo:'MORTGAGE-111',linkDocDate:'2020-01-02',linkSro:'MORTGAGE OFFICE',linkSroCode:'111',mortgageAmount:'100000.10'}}]};}
 return s;
};
async function check(id,key,s,verify=()=>{}){
 if(process.env.STRUCTURED_RELEASE_CASE&&!id.includes(process.env.STRUCTURED_RELEASE_CASE))return;
 const before=JSON.stringify(s),out=await rt.renderStructuredRelease(s,rt.STRUCTURED_RELEASE_VERSIONS[key]);assert.equal(JSON.stringify(s),before);assert.deepEqual(out.result.unmapped,[]);
 const bytes=new Uint8Array(await out.result.blob.arrayBuffer()),text=await rt.docxToText(bytes);const xml=new TextDecoder().decode((await rt.readZip(bytes)).find(part=>part.name==='word/document.xml').data);let headings=0;for(const p of xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)||[]){const t=[...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('');if(/\b(?:Aged|R\/o|Hereinafter)\b/i.test(t))assert.doesNotMatch(p,/<w:sectPr\b/);if(/PHOTOGRAPHS AND FINGERPRINTS/.test(t)&&headings++>0)assert.doesNotMatch(p,/<w:pageBreakBefore\b/);}assert.doesNotMatch(text,/<[^<>]+>|undefined|NaN|[\uE300\uE301\uE310\uE311]|represented by\s*____/);verify(text);
 await writeFile(dir+'/'+id+'.docx',bytes);await writeFile(dir+'/'+id+'.txt',text);report.cases.push({id,key,passed:true});
}
for(const key of Object.keys(rt.STRUCTURED_RELEASE_VERSIONS))await check(key+'-basic',key,make(key));
// The production dashboard label differs from the historical source label.
const localBody=make('municipal');localBody.draft='Gift to Local Bodies';
Object.assign(localBody.form,{claimantPartyType:'Firm / LLP',claimantEntityName:'THE MUNICIPAL COUNCIL, SIRCILLA'});
await check('municipal-dashboard-label','municipal',localBody,text=>{assert.match(text,/THE MUNICIPAL COUNCIL, SIRCILLA/);assert.match(text,/Hyderabad Municipal Corporation Act 1965/);assert.match(text,/Commissioner/);});
// Use the same saved-draft conversion as the dashboard, rather than old source labels.
for(const [instrumentId,variantId,key,mode] of [
 ['sale','outright-absolute-sale-deed','sale','ordinary'],
 ['sale','sale-deed-by-gpa-holder','sale','gpa'],
 ['sale','sale-through-existing-agpa','sale','agpa'],
 ['sale','sale-with-undivided-share','sale','undivided'],
 ['gift','family-gift','gift'],['gift','non-family-gift','gift'],
 ['gift','gift-to-trust-or-charity','gift'],['gift','municipal-gift','municipal'],
 ['release','family-release','release'],['release','co-owner-release','release'],
 ['power_of_attorney','general-power-of-attorney','gpa'],
 ['power_of_attorney','general-power-of-attorney-family','gpa'],
 ['agreement_of_sale','with-possession','agreement'],['agreement_of_sale','without-possession','agreement'],
 ['reconveyance','title-deed','bank'],
 ['reconveyance','mortgage-deed-person-to-person-and-bank-to-person','bank'],
 ['reconveyance','mortgage-deed-person-to-person-and-bank-to-person','person'],
]) {
 const id='dashboard-'+variantId+'-'+key;
 if(process.env.STRUCTURED_RELEASE_CASE&&!id.includes(process.env.STRUCTURED_RELEASE_CASE))continue;
 const dashboard=rt.appStateFor({...rt.newDraft(),instrumentId,variantId});
 const s=key==='sale'?rt.sampleState((mode==='undivided'?'ordinary':mode)+'-plot'):make(key);
 Object.assign(s,{deedType:dashboard.deedType,draft:dashboard.draft});
 if(key==='sale')s.saleDocument=dashboard.saleDocument;
 if(key==='gpa')s.form.poaRelationship='daughter';
 if(variantId==='family-release')s.releaseData.relationships=[{id:'family-relation',releasorId:'primary',releaseeId:'primary',wording:'sister'}];
 const before=JSON.stringify(s);
 const out=await rt.renderArtifact(rt.compileDeed({state:s,instrumentId,variantId,snapshotHash:id,values:rt.mergeValues(s),schedules:rt.scheduleMergesFor(s),rewrites:rt.rewritesFor(s),unresolvedWarnings:[]}),'docx');
 assert.equal(out.manifest.templateVersionId,rt.STRUCTURED_RELEASE_VERSIONS[key]);
 assert.equal(JSON.stringify(s),before);assert.deepEqual(out.result.unmapped,[]);
 const text=await rt.docxToText(new Uint8Array(await out.result.blob.arrayBuffer()));
 assert.doesNotMatch(text,/INCOMPLETE DRAFT DETAILS|undefined|NaN/);
 if(key==='gift')assert.match(text,/GIFT SETTLEMENT DEED/);
 await writeFile(dir+'/'+id+'.docx',new Uint8Array(await out.result.blob.arrayBuffer()));
 report.cases.push({id,key,dashboardLabel:dashboard.draft,passed:true});
}
for(const key of ['sale','release','gift','municipal','agreement','gpa','person'])for(const type of ['Company','Firm / LLP','Society / Association','Others / HUF']){
 const s=make(key);Object.assign(s.form,{executantPartyType:type,executantEntityName:'MIXED COMPANY',executantEntityPan:'ABCDE1234F',executantEntityMobile:'9876543210',executantEntityEmail:'entity@example.test',executantEntityIdProof:'Registration',executantEntityIdProofNo:'PROOF-987',executantEntityAddress:'OFFICE-BASE',executantEntityHNo:'OFFICE-HOUSE-987',executantEntityLocality:'Office Extra Locality',executantEntityVillage:'Office Extra Village',executantEntityMandal:'Office Extra Mandal',executantEntityDistrict:'Office Extra District',executantEntityState:'Telangana',executantEntityPinCode:'500009',executantCompanyClassification:'Private Limited Company',executantFirmSubtype:'LLP',executantSocietyClassification:'Public Trust',executantSocietyTenureFrom:'2026-01-02',executantSocietyTenureTo:'2028-03-04',executantOtherEntityKind:'Family HUF'});
 await check(key+'-entity-'+type.replaceAll(/[^a-z]/gi,'-'),key,s,text=>{assert.match(text,/entity@example.test/);assert.match(text,/OFFICE-HOUSE-987/);assert.match(text,/Office Extra Locality/i);assert.match(text,/98765 43210/);if(type==='Company')assert.match(text,/Private Limited Company/);if(type==='Society / Association'){assert.match(text,/02-01-2026/);assert.match(text,/04-03-2028/);}});
}
for(const key of ['gpa','agreement'])for(const property of ['flat-finished','flat-semi']){
 const s=make(key,property);Object.assign(s.form,{developmentDocNo:'DGPA-ONE',developmentDocDate:'2024-01-02',developmentSro:'DEVELOPMENT OFFICE ONE',developmentSroCode:'DEV-ONE',supplementalDocNo:'ALLOT-ONE',supplementalDocDate:'2025-03-04',supplementalSro:'ALLOTMENT OFFICE ONE',supplementalSroCode:'SUP-ONE',stiltFloors:'2',upperFloors:'7'});
 s.additionalSchedules=[{id:'second-flat',docNames:[],category:'Flat',unit:'Sq. Yards',values:{...s.form,developmentDocNo:'DGPA-TWO',supplementalDocNo:'ALLOT-TWO',flatNo:'202'}}];
 await check(key+'-'+property+'-agreement-records',key,s,text=>{for(const value of ['DGPA-ONE','DGPA-TWO','ALLOT-ONE','ALLOT-TWO','02-01-2024','04-03-2025','DEV-ONE','SUP-ONE'])assert(text.includes(value),value);assert.equal(text.split('DGPA-ONE').length-1,1);assert.equal(text.split('DGPA-TWO').length-1,1);});
}
for(const key of Object.keys(rt.STRUCTURED_RELEASE_VERSIONS)){
 for(const property of (key==='municipal'?['open','part','dismantled']:['open','part','dismantled','house-finished','house-semi','flat-finished','flat-semi']))await check(key+'-'+property,key,make(key,property));
 const s=make(key),version=rt.TEMPLATE_VERSIONS.find(v=>v.id===rt.STRUCTURED_RELEASE_VERSIONS[key]);
 const variant=rt.DEED_DEFINITIONS[version.instrumentId].variants.find(v=>v.label===s.draft)?.id||rt.DEED_DEFINITIONS[version.instrumentId].variants[0].id;
 const snapshot={state:s,instrumentId:version.instrumentId,variantId:variant,snapshotHash:'stage9-synthetic',values:rt.mergeValues(s),schedules:rt.scheduleMergesFor(s),rewrites:rt.rewritesFor(s),unresolvedWarnings:[]};
 const source={kind:'library',versionId:version.id,hash:version.sha256,name:version.id,bytes:new Uint8Array(await readFile(version.asset))};
 const result=await rt.renderArtifact(rt.compileDeed(snapshot,source),'docx');assert.equal(result.manifest.templateVersionId,version.id);assert.equal(result.manifest.templateHash,version.sha256);assert.deepEqual(result.result.unmapped,[]);report.cases.push({id:key+'-compiler-route',key,passed:true});
 await assert.rejects(()=>rt.renderArtifact(rt.compileDeed({...snapshot,state:undefined},source),'docx'),/complete scoped/);report.negativeChecks.push(key+'-missing-scoped-state');
 await assert.rejects(()=>rt.renderArtifact(rt.compileDeed(snapshot,{...source,hash:'invalid'}),'docx'),/integrity/);report.negativeChecks.push(key+'-tampered-pin');
}
for(const key of ['sale','release','gift','municipal','agreement','gpa']){
 const s=make(key);Object.assign(s.form,{executantPartyType:'Company',executantEntityName:'miXeD Company'});
 await check(key+'-mixed-company-case',key,s,text=>assert.match(text,/miXeD Company/));
}
for(const key of ['sale','release','gift','municipal','agreement','gpa','person']){
 const s=make(key);Object.assign(s.form,{executantPartyType:'Minor',executantDob:'2016-01-02',executantGuardianName:'GUARDIAN PERSON',executantGuardianRelationship:'Mother',executantGuardianDob:'1980-01-02',executantGuardianAadhaar:'123456789012',executantGuardianOccupation:'Guardian Custom Occupation',executantGuardianPan:'GUARD-PAN-987',executantCourtOrderNo:'COURT-987',executantCourtName:'DISTRICT COURT',executantCourtOrderDate:'2026-01-02',executantCourtOrderPermitsExecution:'Yes'});
 await check(key+'-minor-guardian-extras',key,s,text=>{assert.match(text,/Guardian Custom Occupation/);assert.match(text,/GUARD-PAN-987/);assert.match(text,/COURT-987/);});
}
for(const key of ['sale','release','gift','municipal','agreement','gpa','person']){
 const s=make(key);Object.assign(s.form,{executantPartyType:'Guardian (సంరక్షకుడు)',executantDob:'1980-01-02',executantGuardianRelationship:'Mother',executantWardName:'WARD CHILD',executantWardDob:'2016-01-02',executantWardRelation:'D/O',executantWardRelativeName:'WARD PARENT',executantWardOccupation:'Ward Custom Occupation',executantWardAadhaar:'123456789012',executantWardPan:'WARD-PAN-987',executantWardMobile:'9876543210',executantWardHNo:'WARD-HOUSE-987',executantCourtOrderNo:'COURT-987',executantCourtName:'DISTRICT COURT',executantCourtOrderDate:'2026-01-02',executantCourtOrderPermitsExecution:'Yes'});
 await check(key+'-legacy-guardian-ward-extras',key,s,text=>{assert.match(text,/Ward Custom Occupation/);assert.match(text,/WARD-PAN-987/);assert.match(text,/WARD-HOUSE-987/);assert.match(text,/WARD PARENT/);});
}
const bankOffice=make('bank');Object.assign(bankOffice.form,{executantPartyType:'Company',executantEntityName:'COMPLETE BANK',executantEntityAddress:'BASE OFFICE CITY',executantEntityHNo:'BANK-HOUSE-987',executantEntityLocality:'Separate Office Locality'});await check('bank-combined-and-component-office','bank',bankOffice,text=>{assert.match(text,/BANK-HOUSE-987/);assert.match(text,/Separate Office Locality/);assert.equal((text.match(/Registered Office at/gi)||[]).length,1);});
const banks=make('bank');Object.assign(banks.form,{executantPartyType:'Company',executantEntityName:'FIRST BANK COMPANY'});banks.additionalExecutants=[{id:'second-bank',docNames:[],values:{...banks.form,executantEntityName:'SECOND BANK COMPANY'}}];await check('multiple-bank-companies','bank',banks,text=>{assert.match(text,/FIRST BANK COMPANY/);assert.match(text,/SECOND BANK COMPANY/);assert.match(text,/SIGNATURES OF THE RELEASORS/);});
for(const side of ['executant','claimant']){const s=make('sale');s[side==='executant'?'additionalExecutants':'additionalClaimants']=[{id:'primary',docNames:[],values:{...s.form}}];await assert.rejects(()=>rt.renderStructuredRelease(s,rt.STRUCTURED_RELEASE_VERSIONS.sale),/duplicate saved/);report.negativeChecks.push('sale-duplicate-primary-'+side);}
await writeFile('notes/staged-template-migration/stage-9/validation.json',JSON.stringify(report,null,2));console.log('PASS: '+report.cases.length+' structured release cases; input state retained.');
