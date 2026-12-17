import {describe,it,expect} from 'vitest';
import {newDraft,draftReducer,appStateFor,resolveDraft} from './source-draft';
import {SALE_FINAL_OPTIONS,saleFinalRecordErrors} from './sale-final-fields';
import {scheduleMergesFor} from './merge';
import {resolveSroSelection} from './sro-directory';
import {profileFields,sectionFields,cleanCandidate} from './upload-extraction';
import {defaultTemplateForDraft,updateSavedDeedTemplate} from './template-version-status';
import type {SavedDeed} from './saved-deeds';

describe('Sale v14 saved records and extraction contracts',()=>{
 it('retains independent historical documents through edit, ordering, save and reload',()=>{
  let d=newDraft();
  const edit=(role:'property'|'link',id:string,key:string,value:string)=>{d=draftReducer(d,{type:'manual',key:role+'|'+id+'|'+key,value});};
  edit('property','primary','category','Vacant Plot');edit('property','second','category','Open Place');
  for(const [id,property,no,date] of [['first','primary','FIRST/2010','2010-01-02'],['next','primary','NEXT/2015','2015-03-04'],['other','second','OTHER/2000','2000-05-06']]){
   d=draftReducer(d,{type:'link-property',record:id,propertyId:property});
   for(const [field,value] of Object.entries({linkOption:'previousRegisteredDeed',previousLinkDocType:'Sale Deed',previousLinkDocNo:no,previousLinkDocDate:date,previousLinkSro:'SIRCILLA',previousLinkSroCode:'1607'}))edit('link',id,field,value);
  }
  edit('link','first','previousLinkDocNo','EDITED/2010');
  d=draftReducer(d,{type:'record-order',scope:'link:primary',ids:['next','first']});
  const state=appStateFor(JSON.parse(JSON.stringify(d)));
  const schedules=scheduleMergesFor(state);
  expect(schedules[0].saleFinalRecords?.previousRegisteredDeed.map(r=>[r['Previous Link Doct.No.'],r['Previous Link Doct.Date']])).toEqual([['NEXT/2015','04-03-2015'],['EDITED/2010','02-01-2010']]);
  expect(schedules[1].saleFinalRecords?.previousRegisteredDeed[0]['Previous Link Doct.No.']).toBe('OTHER/2000');
  expect(schedules[0].titleValues?.['Link Doct.No.']).toBe('');
 });
 it('supports a separate searchable SRO selector and saved code for both history types',()=>{
  expect(resolveSroSelection('previousLinkSro','HYDERABAD')).toBeTruthy();
  const selection=resolveSroSelection('earlierLinkSro','Custom Historical Office');
  expect(selection).toBeTruthy();
  expect(JSON.stringify(selection)).toContain('earlierLinkSro');
 });
 it('bounds each upload to its own card and includes historical facts in one Link Deed read',()=>{
  for(const option of SALE_FINAL_OPTIONS){
   const profile=('phase1:'+option.id) as Parameters<typeof profileFields>[0];
   const own=option.fields.map(f=>f.id);
   expect(profileFields(profile)).toEqual(own);
   expect(sectionFields(profile)).toHaveLength(1);
   expect(profileFields('phase1:linkDoc')).toEqual(expect.arrayContaining(own));
  }
  expect(profileFields('phase1:rera')).not.toContain('consid');
  const c=cleanCandidate({role:'property',record:'primary',field:'reraRegistrationDate',value:'08-07-2021',quote:'RERA registration dated 08-07-2021',region:'RERA certificate',historical:false,handwritten:false},1,1,'phase1:rera');
  expect(c?.role).toBe('link');expect(c?.value).toBe('2021-07-08');
 });
 it('routes source-backed RERA facts only to their assigned saved record and retains manual precedence',()=>{
  let d=newDraft();d=draftReducer(d,{type:'manual',key:'link|rera-card|linkOption',value:'rera'});
  d=draftReducer(d,{type:'manual',key:'link|rera-card|reraRegistrationNo',value:'MANUAL-RERA'});
  d=draftReducer(d,{type:'add',source:{id:'evidence',name:'rera.pdf',hash:'test',status:'queued',revision:0,profile:'phase1:rera',assignment:{role:'link',record:'rera-card',propertyRecord:'primary'}}});
  d=draftReducer(d,{type:'job',draftId:d.id,sourceId:'evidence',sourceRevision:0,patch:{status:'done',result:{candidates:[{id:'candidate',role:'link',record:'primary',field:'reraRegistrationNo',value:'EXTRACTED-RERA',quote:'EXTRACTED-RERA',page:1,region:'RERA certificate',historical:false,handwritten:false,status:'accepted'}],plans:[],notes:[]}}});
  const restored=JSON.parse(JSON.stringify(d));
  expect(resolveDraft(restored).values['link|rera-card|reraRegistrationNo']).toBe('MANUAL-RERA');
  expect(restored.sources[0].assignment.record).toBe('rera-card');
 });
 it('reports incomplete records and invalid dates without inventing a historical share',()=>{
  expect(saleFinalRecordErrors({linkOption:'jointAcquisition',historicalVendorShare:'one half'}).join(' ')).toContain('Historical Vendor Share Extent');
  expect(saleFinalRecordErrors({linkOption:'rera',reraRegistrationNo:'RERA',reraRegistrationDate:'2026-02-30'})).not.toHaveLength(0);
  expect(saleFinalRecordErrors({linkOption:'rera'})).toEqual([]);
 });
 it('advances built-in saved defaults, invalidates metadata and preserves explicit custom selection',()=>{
  const draft=newDraft();expect(defaultTemplateForDraft(draft,{})?.versionId).toBe('sale-deed-v17');
  const original={draft,templateMode:'built-in',sourceFiles:{},generationManifest:{preservationVersion:'2026-12-12.5'}} as unknown as SavedDeed;
  const next=updateSavedDeedTemplate(original,{});expect(next.draft).toBe(draft);expect(next.sourceFiles).toBe(original.sourceFiles);expect(next.generationManifest).toBeNull();
  const custom={...original,templateMode:'custom',generationManifest:null} as SavedDeed;
  expect(updateSavedDeedTemplate(custom,{})).toBe(custom);
 });
});
