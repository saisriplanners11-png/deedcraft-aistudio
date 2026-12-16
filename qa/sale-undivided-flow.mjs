import assert from 'node:assert/strict';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
const rt=await loadTemplateRuntime();let count=0;
for(const mode of ['ordinary','gpa','agpa','undivided'])for(const category of ['plot','open','house-finished','house-semi','flat-finished','flat-semi','dismantled','part']){
 const state=rt.sampleState((mode==='undivided'?'ordinary':mode)+'-'+category);state.deedType='Sale';state.saleDocument=mode;state.additionalExecutants=[{id:'second',values:{...state.form,executantName:'Second Vendor'},docNames:[]}];state.additionalClaimants=[{id:'second-buyer',values:{...state.form,claimantName:'Second Buyer'},docNames:[]}];
 state.linkRecordsBySchedule={primary:[{id:'history',docNames:[],values:{linkOption:'jointAcquisition',otherOriginalJointPurchasers:'Original Owner',originalAcquisitionExtent:'800',historicalVendorShare:'one half',historicalVendorShareExtent:'400'}}]};
 state.vendorSharesBySchedule={primary:{primary:'37.25'}};state.vendeeSharesBySchedule={primary:{primary:'20'}};
 if(['gpa','agpa'].includes(mode))state.saleAuthority.attorneys[0].principalIds.push(...state.additionalExecutants.map(p=>p.id));
 const before=JSON.stringify(state),schedules=rt.scheduleMergesFor(state);
 const snapshot={state,instrumentId:'sale',variantId:rt.saleVariant(mode),snapshotHash:'shares-'+mode+'-'+category,values:rt.mergeValues(state),schedules,rewrites:rt.rewritesFor(state),unresolvedWarnings:[]};
 const result=await rt.renderArtifact(rt.compileDeed(snapshot),'docx');assert.equal(result.manifest.templateVersionId,'sale-deed-v16');
 const text=await rt.docxToText(new Uint8Array(await result.result.blob.arrayBuffer()));
 if(mode==='undivided')assert.match(text,/37\.25%/);else assert.doesNotMatch(text,/37\.25%|following undivided shares:/);
 assert.equal(JSON.stringify(state),before);assert.doesNotMatch(text,/<[^<>]+>|CURRENT TEMPLATE REVIEW/);count++;
}
console.log('PASS '+count+' v15 default Word downloads across all Sale modes and eight property branches.');
