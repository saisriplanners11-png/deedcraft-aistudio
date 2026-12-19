import { compileDeed, renderArtifact } from './deed-compiler';
import { mergeValues, scheduleMergesFor, rewritesFor } from './merge';
import {it,expect,vi} from 'vitest';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
vi.mock('./template',()=>({loadSaleDeedTemplate:async()=>new Uint8Array(await readFile('sale-deed-template-v12.docx')),loadTemplate:async(id:string)=>new Uint8Array(await readFile(id==='sale-grouped-experimental-v1'?'structured-templates/sale-deed-grouped-experimental-v1.docx':id==='sale-deed-v10'?'sale-deed-template-v10.docx':id==='sale-deed-v12'?'sale-deed-template-v12.docx':'structured-templates/sale-deed-v16.docx'))}));
import {initialState,type AppState} from './logic';
import {newDraft,draftReducer,appStateFor} from './source-draft';
import {saleGroupErrors,saleGroupTotals,assignSaleProperty} from './sale-grouped';
import {renderGroupedSale} from './sale-grouped-template';
import {readZip} from './docx';
async function checkEveryWordPart(blob:Blob,label:string){
 const entries=await readZip(new Uint8Array(await blob.arrayBuffer()));
 for(const entry of entries.filter(e=>/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(e.name))){
  const xml=new TextDecoder().decode(entry.data);
  const content=[...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
  expect(content,label+' '+entry.name).not.toMatch(/<[^<>]+>|\[(?:IF|END IF)[^\]]*\]|CURRENT TEMPLATE REVIEW|undefined|NaN/);
 }
}
it('preserves both modes, groups and original consideration through switching and JSON reload',()=>{
 let d=newDraft();d=draftReducer(d,{type:'manual',key:'property|primary|consid',value:'999'});
 d=draftReducer(d,{type:'sale-groups',value:[{id:'g',sellerIds:['primary'],parts:[{propertyId:'primary',buyerIds:['primary'],value:'123.45'}]}]});
 d=draftReducer(d,{type:'sale-flow',value:'grouped'});expect(appStateFor(d).form.consid).toBe('123.45');
 d=draftReducer(d,{type:'sale-flow',value:'v16'});expect(appStateFor(d).form.consid).toBe('999');expect(JSON.parse(JSON.stringify(d)).saleGroups[0].parts[0].value).toBe('123.45');
 expect(saleGroupTotals([{id:'g',sellerIds:[],parts:[{propertyId:'p',buyerIds:[],value:'0.10'},{propertyId:'q',buyerIds:[],value:'0.20'}]}]).total).toBe(30n);
});
for(const category of ['Open Place','Vacant Plot','Part open place','Demolished','Residential','Flat','Semi House','Semi Flat'])it('renders grouped '+category+' without source controls or unresolved slots',async()=>{
 vi.stubGlobal('fetch',async(url:string)=>({ok:true,arrayBuffer:async()=>{const b=await readFile(url.includes('experimental')?'structured-templates/sale-deed-grouped-experimental-v1.docx':'structured-templates/sale-deed-v16.docx');return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);}}));
 const actualCategory=category==='Semi House'?'Residential':category==='Semi Flat'?'Flat':category;
 const s:AppState={...initialState,deedType:'Sale',saleDocument:'ordinary',saleFlow:'grouped',category:actualCategory,unit:'Sq. Yards',primaryExecutantId:'primary',primaryClaimantId:'primary',form:{...initialState.form,executantName:'Seller Alpha',claimantName:'Buyer One',extentSqYards:'200',extentSqMeters:'167.23',surveyNo:'42',plotNo:'9',bearingHNo:'1-2',village:'Sample',mandal:'Sample',district:'Sample',locality:'Sample',consid:'100000',govtRate:'500',executionDate:'2026-12-18',houseStage:category==='Semi House'?'Semi-finished':'Finished',flatStage:category==='Semi Flat'?'Semi-finished':'Finished',flatNo:'101',flatFloorNo:'First',apartmentName:'Sample',udsSqYards:'50',superBuiltUpAreaSqFt:'1000',parkingAreaSqFt:'100',buildingAge:'5',roofMaterial:'RCC',linkDocNo:'123/2020',linkDocDate:'2020-01-02',linkDocType:'Sale Deed',linkSro:'Sample',linkSroCode:'1001'},saleGroups:[{id:'a',sellerIds:['primary'],parts:[{propertyId:'primary',buyerIds:['primary'],value:'100000'}]}]};
 s.structureDetailsBySchedule={primary:{totalFloors:'2',rows:[{id:'g',floorNo:'Ground',structureType:'R.C.C.',customStructureType:'',stage:'Finished',buildingAge:'5',builtUpAreaSqFt:'900'},{id:'f',floorNo:'First',structureType:'Tin Shed',customStructureType:'',stage:'Finished',buildingAge:'2',builtUpAreaSqFt:'400'}]}};
 expect(saleGroupErrors(s)).toEqual([]);
 const out=await renderGroupedSale(s);expect(out.result.unmapped).toEqual([]);
 const bytes=new Uint8Array(await out.result.blob.arrayBuffer());const zip=await readZip(bytes),xml=new TextDecoder().decode(zip.find(e=>e.name==='word/document.xml')!.data);const text=[...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('');
 const sourceEntries=await readZip(new Uint8Array(await readFile('structured-templates/sale-deed-grouped-experimental-v1.docx'))),sourceXml=new TextDecoder().decode(sourceEntries.find(e=>e.name==='word/document.xml')!.data);
 const plain=(q:string)=>[...q.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('');
 for(const literal of ['SALE DEED','DECLARATION']){
  const original=[...sourceXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0]).find(q=>plain(q)===literal)!;
  const generated=[...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0]).find(q=>plain(q)===literal)!;
  expect(generated.match(/<w:rPr(?:\s[^>]*)?>[\s\S]*?<\/w:rPr>/g)).toEqual(original.match(/<w:rPr(?:\s[^>]*)?>[\s\S]*?<\/w:rPr>/g));
 }
 expect(text).toContain('Belongs to Seller Alpha');expect(text).toContain('Buyer One');expect(text).not.toContain('PART (1)');expect(text).not.toMatch(/&lt;|CURRENT TEMPLATE REVIEW|undefined|NaN/);
 if(category==='Open Place'){
  const compiled=await renderArtifact(compileDeed({instrumentId:'sale',variantId:'outright-absolute-sale-deed',snapshotHash:'grouped-test',state:s,values:mergeValues(s),schedules:scheduleMergesFor(s),rewrites:rewritesFor(s),unresolvedWarnings:[]}),'docx');
  expect(compiled.manifest.templateVersionId).toBe('sale-grouped-experimental-v1');expect(compiled.result.unmapped).toEqual([]);
  for(const [sellerCount,buyerCount] of [[1,2],[2,1]]){
   const combination={...s,additionalExecutants:sellerCount===2?[{id:'joint',docNames:[],values:{...s.form,executantName:'Joint Seller'}}]:[],additionalClaimants:buyerCount===2?[{id:'joint',docNames:[],values:{...s.form,claimantName:'Joint Buyer'}}]:[],saleGroups:[{id:'a',sellerIds:sellerCount===2?['primary','joint']:['primary'],parts:[{propertyId:'primary',buyerIds:buyerCount===2?['primary','joint']:['primary'],value:'100000'}]}]};
   const rendered=await renderGroupedSale(combination);expect(rendered.result.unmapped).toEqual([]);
   const cx=new TextDecoder().decode((await readZip(new Uint8Array(await rendered.result.blob.arrayBuffer()))).find(e=>e.name==='word/document.xml')!.data);
   expect(cx).toContain(sellerCount===2?'Joint Seller':'Joint Buyer');expect(cx).not.toContain('PART (1)');
  }
  const minorState={...s,form:{...s.form,claimantPartyType:'Minor',claimantName:'Minor Child',claimantDob:'2014-01-02',claimantGuardianName:'Guardian Adult',claimantGuardianRelationship:'Father',claimantGuardianDob:'1980-01-02',claimantGuardianAadhaar:'123456789012'}};
  const minor=await renderGroupedSale(minorState);const mx=new TextDecoder().decode((await readZip(new Uint8Array(await minor.result.blob.arrayBuffer()))).find(e=>e.name==='word/document.xml')!.data);
  expect(mx).toContain('PHOTOGRAPHS AND FINGERPRINTS');expect(mx).toContain('Minor Child');expect(mx).toContain('Guardian Adult');expect(mx).not.toContain('&lt;');
  await mkdir('tmp/sale-grouped',{recursive:true});
  await writeFile('tmp/sale-grouped/minor.docx',new Uint8Array(await minor.result.blob.arrayBuffer()));
 }
 s.additionalClaimants=[{id:'buyer-two',docNames:[],values:{...s.form,claimantName:'Buyer Two'}}];
 s.additionalSchedules=[{id:'second',docNames:[],category:'Vacant Plot',unit:'Sq. Yards',values:{...s.form,plotNo:'99',surveyNo:'999',village:'Second Village'}},{id:'third',docNames:[],category:'Open Place',unit:'Sq. Yards',values:{...s.form,surveyNo:'777',village:'Third Village'}}];
 s.saleGroups=[{id:'a',sellerIds:['primary'],parts:[{propertyId:'primary',buyerIds:['primary'],value:'100000'},{propertyId:'second',buyerIds:['buyer-two'],value:'200000'}]},{id:'b',sellerIds:['primary'],parts:[{propertyId:'third',buyerIds:['primary','buyer-two'],value:'300000'}]}];
 expect(saleGroupErrors(s)).toEqual([]);
 const mixed=await renderGroupedSale(s);expect(mixed.result.unmapped).toEqual([]);
 const mixedBytes=new Uint8Array(await mixed.result.blob.arrayBuffer());const mixedXml=new TextDecoder().decode((await readZip(mixedBytes)).find(e=>e.name==='word/document.xml')!.data);
 expect(mixedXml).toContain('PART (2)');expect(mixedXml).toContain('Buyer Two');expect(mixedXml).toContain('6,00,000');
 s.additionalExecutants=[{id:'seller-two',docNames:[],values:{...s.form,executantName:'Seller Beta'}}];s.saleGroups![0].sellerIds.push('seller-two');
 const identity={Relation:'S/O',RelativeName:'Parent',Dob:'1980-01-02',Occupation:'Business',HNo:'1-2',Village:'Sample',Mandal:'Sample',District:'Sample',State:'Telangana',PinCode:'500001',Aadhaar:'123456789012'};
 Object.assign(s.form,Object.fromEntries(Object.entries(identity).map(([k,v])=>['executant'+k,v])));
 Object.assign(s.additionalExecutants[0].values,Object.fromEntries(Object.entries(identity).map(([k,v])=>['executant'+k,v])));
 for(const mode of ['ordinary','gpa','agpa','undivided'] as const){
  for(const id of ['primary','second','third'])s.linkRecordsBySchedule[id]=[{id:'tax-'+id,docNames:[],values:{linkOption:'houseTax',houseTaxReceiptNo:'TAX-'+id,taxPaidDate:'2026-01-15',localBodyName:'Sample Council'}},{id:'title-'+id,docNames:[],values:{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:'TITLE-'+id,linkDocDate:'2020-01-02',linkSro:'Sample Office',linkSroCode:'1001'}}];
  const modeState={...s,saleDocument:mode,saleAuthority:{documentNo:'AUTH-123',documentDate:'2020-01-02',bookNumber:'1',sro:'Sample',sroCode:'1001',adjustedAmount:'1000',attorneys:[{id:'attorney',principalIds:['primary','seller-two'],values:{...identity,Name:'Attorney Person'}}]}};
  const result=await renderGroupedSale(modeState);expect(result.result.unmapped).toEqual([]);
  const bx=new TextDecoder().decode((await readZip(new Uint8Array(await result.result.blob.arrayBuffer()))).find(e=>e.name==='word/document.xml')!.data);
  expect(bx).toContain('Seller Beta');expect(bx).not.toContain('&lt;');
  await checkEveryWordPart(result.result.blob,category+' '+mode);
  if(mode==='undivided'){
   const active=structuredClone(modeState);
   active.vendorSharesBySchedule={primary:{primary:'50','seller-two':'50'},second:{primary:'25','seller-two':'75'},third:{'seller-two':'100'}};
   active.vendeeSharesBySchedule={primary:{primary:'100'},second:{'buyer-two':'100'},third:{primary:'40','buyer-two':'60'}};
   for(const id of ['primary','second','third'])active.linkRecordsBySchedule[id]=[{id:'history-'+id,docNames:[],values:{linkOption:'jointAcquisition',otherOriginalJointPurchasers:'Historical Owner '+id,originalAcquisitionExtent:'800',historicalVendorShare:'50',historicalVendorShareExtent:'400'}}];
   const historical=await renderGroupedSale(active);expect(historical.result.unmapped).toEqual([]);await checkEveryWordPart(historical.result.blob,category+' active undivided shares');
  }
 }

 await mkdir('tmp/sale-grouped',{recursive:true});await writeFile('tmp/sale-grouped/mixed-'+category.replaceAll(' ','-')+'.docx',mixedBytes);
 await mkdir('tmp/sale-grouped',{recursive:true});await writeFile('tmp/sale-grouped/'+category.replaceAll(' ','-')+'.docx',bytes);
},60000);

it('moves assigned property parts between schedules with stable values and Vendee IDs',()=>{
 const groups=[{id:'a',sellerIds:['vendor-a'],parts:[{propertyId:'one',buyerIds:['vendee-a'],value:'123.45'},{propertyId:'two',buyerIds:['vendee-b'],value:'500'}]},{id:'b',sellerIds:['vendor-b'],parts:[]}];
 const before=JSON.stringify(groups),moved=assignSaleProperty(groups,'one','b');
 expect(moved[1].parts).toEqual([groups[0].parts[0]]);expect(moved[0].parts).toEqual([groups[0].parts[1]]);
 expect(JSON.stringify(groups)).toBe(before);expect(assignSaleProperty(groups,'one','missing')).toBe(groups);
 expect(assignSaleProperty(moved,'one','')[1].parts).toEqual([]);
});
