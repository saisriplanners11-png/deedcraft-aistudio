import assert from 'node:assert/strict';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
const rt=await loadTemplateRuntime();let cases=0;
for(const mode of ['ordinary','gpa','agpa','undivided'])for(const vendors of [1,2,3])for(const buyers of [1,2,3]){
 const s=rt.sampleState((mode==='undivided'?'ordinary':mode)+'-plot');s.deedType='Sale';s.saleDocument=mode;
 s.additionalExecutants=Array.from({length:vendors-1},(_,i)=>({id:'e'+i,values:{...s.form,executantName:'Vendor '+i},docNames:[]}));
 s.additionalClaimants=Array.from({length:buyers-1},(_,i)=>({id:'c'+i,values:{...s.form,claimantName:'Buyer '+i},docNames:[]}));
 s.vendorSharesBySchedule={primary:{primary:'50'}};s.vendeeSharesBySchedule={primary:{primary:'25'}};
 s.linkRecordsBySchedule={primary:[{id:'history',docNames:[],values:{linkOption:'jointAcquisition',otherOriginalJointPurchasers:'Original Owner',originalAcquisitionExtent:'800',historicalVendorShare:'one half',historicalVendorShareExtent:'400'}}]};
 if(['gpa','agpa'].includes(mode))s.saleAuthority.attorneys[0].principalIds.push(...s.additionalExecutants.map(p=>p.id));
 const before=JSON.stringify(s), schedules=rt.scheduleMergesFor(s);
 const result=await rt.renderArtifact(rt.compileDeed({state:s,instrumentId:'sale',variantId:rt.saleVariant(mode),snapshotHash:`matrix-${mode}-${vendors}-${buyers}`,values:rt.mergeValues(s),schedules,rewrites:rt.rewritesFor(s),unresolvedWarnings:[]}),'docx');
 const bytes=new Uint8Array(await result.result.blob.arrayBuffer());const t=await rt.docxToText(bytes);
 assert.equal(/THE Vendors convey the Schedule Property in the following undivided shares:/.test(t),mode==='undivided'&&vendors>1,`${mode} ${vendors}/${buyers} vendor`);
 assert.equal(/The vendees acquire the Schedule Property in the following undivided shares:/.test(t),mode==='undivided'&&buyers>1,`${mode} ${vendors}/${buyers} claimant`);
 assert.equal(JSON.stringify(s),before);assert.doesNotMatch(t,/<Optional (?:Vendor|Vendee) Allocations>|undefined|NaN/);cases++;
}
console.log(`PASS: ${cases} actual default Word downloads, all Sale modes and 1/2/3-party combinations; exact share sentences, inactive sides and saved data checked.`);
