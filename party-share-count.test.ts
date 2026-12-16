import {describe,it,expect} from 'vitest';
import {initialState,generationBlockers,type AppState} from './logic';
import {partyShareSideEnabled} from './sale-options';
import {mergeValues,scheduleMergesFor} from './merge';

describe('party-count share activation across deeds',()=>{
 it('retains saved percentages and extent overrides when reducing and restoring a side',()=>{
  const state={...initialState,deedType:'Sale',saleDocument:'undivided',additionalExecutants:[{id:'second',values:{executantName:'Second Seller'},docNames:[]}],vendorSharesBySchedule:{primary:{primary:'50',second:'25'}},shareExtentOverrides:{'executant|primary|shareExtentSqYards:primary':'88'}} as AppState;
  expect(scheduleMergesFor(state)[0].vendorShares?.[0].extentSqYards).toBe('88');
  const single=JSON.parse(JSON.stringify({...state,additionalExecutants:[]}));
  expect(scheduleMergesFor(single)[0].vendorShares).toBeUndefined();
  expect(single.vendorSharesBySchedule).toEqual(state.vendorSharesBySchedule);
  single.additionalExecutants=state.additionalExecutants;
  expect(scheduleMergesFor(single)[0].vendorShares?.[0].extentSqYards).toBe('88');
 });
 for(const deedType of ['Sale','Gift','Release','Deed Of Reconvayance','Agreement of Sale Cum GPA','GPA/Power of Attorney','Partition'])
 for(const executants of [1,2,3])for(const claimants of [1,2,3])it(`${deedType}: ${executants} executants / ${claimants} claimants`,()=>{
  const state={...initialState,deedType,saleDocument:'undivided',form:{...initialState.form,extentSqYards:'200',executantName:'Seller',claimantName:'Buyer'},additionalExecutants:Array.from({length:executants-1},(_,i)=>({id:'e'+i,values:{executantName:'Seller '+i},docNames:[]})),additionalClaimants:Array.from({length:claimants-1},(_,i)=>({id:'c'+i,values:{claimantName:'Buyer '+i},docNames:[]})),vendorSharesBySchedule:{primary:{primary:'50'}},vendeeSharesBySchedule:{primary:{primary:'25'}}} as AppState;
  const before=JSON.stringify(state);
  expect(partyShareSideEnabled(state,'executant')).toBe(executants>1);
  expect(partyShareSideEnabled(state,'claimant')).toBe(claimants>1);
  const schedules=scheduleMergesFor(state);
  if(executants===1)expect(schedules[0].vendorShares).toBeUndefined();
  if(claimants===1)expect(schedules[0].vendeeShares).toBeUndefined();
  const values=mergeValues(state);
  if(executants===1)expect(values['Executant Share']).toBe('');
  if(claimants===1)expect(values['Claimant Share']).toBe('');
  expect(JSON.stringify(state)).toBe(before);
  const invalid={...state,vendorSharesBySchedule:{primary:{primary:'101'}},vendeeSharesBySchedule:{primary:{primary:'101'}}};
  const errors=generationBlockers(invalid);
  expect(errors.some(e=>e.id.startsWith('vendor-share-'))).toBe(executants>1 && !['Partition','Deed Of Reconvayance'].includes(deedType));
  expect(errors.some(e=>e.id.startsWith('vendee-share-'))).toBe(claimants>1 && !['Partition','Deed Of Reconvayance'].includes(deedType));
 });
});
