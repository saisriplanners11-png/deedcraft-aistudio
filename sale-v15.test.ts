import {describe,it,expect} from 'vitest';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {saleUndividedHistoryErrors} from './sale-options';
import {initialState} from './logic';
import {defaultTemplateForDraft} from './template-version-status';
import {newDraft} from './source-draft';
import {SALE_V15_HASH} from './sale-final-fields';
describe('Sale v15 source and historical facts',()=>{
 it('pins the exact latest upload and defaults all Sale options to v15',async()=>{
  expect(createHash('sha256').update(await readFile('structured-templates/sale-deed-v15.docx')).digest('hex')).toBe(SALE_V15_HASH);
  for(const variantId of ['outright-absolute-sale-deed','sale-deed-by-gpa-holder','sale-through-existing-agpa','sale-with-undivided-share'])expect(defaultTemplateForDraft({...newDraft(),variantId},{})?.versionId).toBe('sale-deed-v17');
 });
 it('requires independent historical acquisition facts only when current vendor shares activate the recitals',()=>{
  const s={...initialState,deedType:'Sale',saleDocument:'undivided' as const,additionalExecutants:[{id:'second',values:{executantName:'Second'},docNames:[]}],vendorSharesBySchedule:{primary:{primary:'50'}},vendeeSharesBySchedule:{primary:{primary:'25'}}};
  expect(saleUndividedHistoryErrors(s)[0]).toContain('Historical Joint Acquisition');
  expect(saleUndividedHistoryErrors({...s,saleDocument:'ordinary'})).toEqual([]);
  expect(saleUndividedHistoryErrors({...s,vendorSharesBySchedule:{}})).toEqual([]);
  const records={primary:[{id:'historic',docNames:[],values:{linkOption:'jointAcquisition',otherOriginalJointPurchasers:'Original Owner',originalAcquisitionExtent:'800',historicalVendorShare:'one quarter',historicalVendorShareExtent:'200'}}]};
  expect(saleUndividedHistoryErrors({...s,linkRecordsBySchedule:records})).toEqual([]);
  expect(records.primary[0].values.historicalVendorShare).toBe('one quarter');
 });
});
