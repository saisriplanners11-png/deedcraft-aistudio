import {readFile} from 'node:fs/promises';
import {vi} from 'vitest';
vi.mock('./template',()=>({loadSaleDeedTemplate:async()=>new Uint8Array(await readFile('sale-deed-template-v12.docx')),loadTemplate:async(id:string)=>new Uint8Array(await readFile(id==='sale-deed-v10'?'sale-deed-template-v10.docx':'sale-deed-template-v12.docx'))}));
import {describe,it,expect} from 'vitest';
import {newDraft,appStateFor,draftReducer} from './source-draft';
import {initialState,generationBlockers} from './logic';
import {mergeValues,scheduleMergesFor,rewritesFor} from './merge';
import {partySharesEnabled,saleVariant,saleDocumentForVariant,saleAuthorityErrors} from './sale-options';
import {fillSaleDeed,docxToText} from './docx';
describe('Sale with Undivided Share',()=>{
 it('restores the explicit option without authority defaults and retains saved shares when switching',()=>{
  const d=newDraft();d.variantId=saleVariant('undivided');d.vendorSharesBySchedule={primary:{primary:'40'}};d.vendeeSharesBySchedule={primary:{primary:'25'}};
  const restored=JSON.parse(JSON.stringify(d));const active=appStateFor(restored);
  expect(active.saleDocument).toBe('undivided');expect(active.form.executantPartyType).toBe('Individual');expect(saleAuthorityErrors(active)).toEqual([]);
  expect(mergeValues(active)['Executant Share']).toBe(''); // Single-party saved shares stay inactive.
  for(const mode of ['ordinary','gpa','agpa'] as const){
   Object.assign(restored,draftReducer(restored,{type:'instrument',instrumentId:'sale',variantId:saleVariant(mode)}));const inactive=appStateFor(restored);
   expect(partySharesEnabled(inactive)).toBe(false);expect(mergeValues(inactive)['Executant Share']).toBe('');expect(mergeValues(inactive)['Ownership Vendor Enabled']).toBe('false');expect(scheduleMergesFor(inactive)[0].vendorShares).toBeUndefined();
  }
  restored.variantId=saleVariant('undivided');expect(appStateFor(restored).vendorSharesBySchedule).toEqual(d.vendorSharesBySchedule);
  expect(saleDocumentForVariant(restored.variantId)).toBe('undivided');
 });
 it('ignores invalid inactive shares while validating them in the selected share option',()=>{
  const state={...initialState,deedType:'Sale',additionalExecutants:[{id:'second',values:{executantName:'Second'},docNames:[]}],vendorSharesBySchedule:{primary:{primary:'101'}}};
  expect(generationBlockers({...state,saleDocument:'ordinary'}).filter(x=>x.id.startsWith('vendor-share'))).toEqual([]);
  expect(generationBlockers({...state,saleDocument:'undivided'}).some(x=>x.id.startsWith('vendor-share'))).toBe(true);
 });
 it('prints only entered party allocations under the operative clause in actual Word output',async()=>{
  for(const mode of ['ordinary','gpa','agpa','undivided'] as const){
   const state={...initialState,deedType:'Sale',category:'Vacant Plot',saleDocument:mode,additionalExecutants:[{id:'second',values:{executantName:'Second'},docNames:[]}],form:{...initialState.form,executantName:'Share Seller',claimantName:'Share Buyer',extentSqYards:'200'},vendorSharesBySchedule:{primary:{primary:'40'}},vendeeSharesBySchedule:{}};
   // Authority modes are covered by the full authority suite; inspect their inactive merge here.
   if(mode==='gpa'||mode==='agpa'){expect(scheduleMergesFor(state)[0].vendorShares).toBeUndefined();continue;}
   const schedules=scheduleMergesFor(state);const result=await fillSaleDeed(mergeValues(state),schedules[0].variant,rewritesFor(state),schedules);
   const text=await docxToText(new Uint8Array(await result.blob.arrayBuffer()));
   if(mode==='undivided'){expect(text).toContain('40% (80 Sq. Yards)');expect(text.slice(0,text.indexOf('NOW THIS SALE DEED'))).not.toContain('40%');expect(text.slice(text.indexOf('SCHEDULE OF PROPERTY'))).not.toContain('40%');}
   else expect(text).not.toContain('40%');
  }
 });
});
