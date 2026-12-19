import { compileDeed, renderArtifact } from './deed-compiler';
import { mergeValues, scheduleMergesFor, rewritesFor } from './merge';
import {it,expect,vi} from 'vitest';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
vi.mock('./template',()=>({loadSaleDeedTemplate:async()=>new Uint8Array(await readFile('sale-deed-template-v12.docx')),loadTemplate:async(id:string)=>new Uint8Array(await readFile(id.startsWith('sale-grouped-experimental-')?'structured-templates/'+id.replace('sale-grouped-','sale-deed-grouped-')+'.docx':id==='sale-deed-v10'?'sale-deed-template-v10.docx':id==='sale-deed-v12'?'sale-deed-template-v12.docx':'structured-templates/sale-deed-v16.docx'))}));
import {initialState,type AppState} from './logic';
import {newDraft,draftReducer,appStateFor} from './source-draft';
import {saleGroupErrors,saleGroupTotals,assignSaleProperty,withSaleSharedTitles} from './sale-grouped';
import {renderGroupedSale,formatGroupedSaleHeadings,deduplicateGroupedSaleClauses} from './sale-grouped-template';
import {readZip} from './docx';
it('groups shared title record IDs across non-adjacent schedules while retaining property and NALA recitals',async()=>{
 const values={...initialState.form,executantName:'Vendor Alpha',claimantName:'Vendee One',extentSqYards:'100',surveyNo:'101',village:'First Village',mandal:'Sample',sro:'Sample',executionDate:'2026-12-19'};
 const link=(id:string,no:string)=>({id,docNames:[],values:{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:no,linkDocDate:'2020-01-02',linkSro:'Sample',linkSroCode:'1001'}});
 const nala=(id:string,no:string)=>({id,docNames:[],values:{linkOption:'nala',nalaOrderNo:no,nalaOrderDate:'2021-01-02',nalaExtent:'100'}});
 const state:AppState={...initialState,deedType:'Sale',saleDocument:'ordinary',saleFlow:'grouped',category:'Open Place',unit:'Sq. Yards',primaryExecutantId:'primary',primaryClaimantId:'primary',form:values,
  additionalSchedules:[{id:'second',docNames:[],category:'Open Place',unit:'Sq. Yards',values:{...values,surveyNo:'202',village:'Second Village'}},{id:'third',docNames:[],category:'Open Place',unit:'Sq. Yards',values:{...values,surveyNo:'303',village:'Third Village'}}],
  saleGroups:['primary','second','third'].map((propertyId,i)=>({id:String(i),sellerIds:['primary'],parts:[{propertyId,buyerIds:['primary'],value:'100000'}]})),
  linkRecordsBySchedule:{primary:[link('shared','1111/2020'),nala('nala-a','NALA-A')],second:[link('independent','2222/2020'),nala('nala-b','NALA-B')],third:[link('third-own','3333/2020'),nala('nala-c','NALA-C')]},saleSharedTitleIds:{third:'shared'}};
 const plain=(xml:string)=>[...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&amp;/g,'&');
 const render=async(s:AppState)=>{const out=await renderGroupedSale(s);expect(out.result.unmapped).toEqual([]);await checkEveryWordPart(out.result.blob,'shared title');return new TextDecoder().decode((await readZip(new Uint8Array(await out.result.blob.arrayBuffer()))).find(e=>e.name==='word/document.xml')!.data);};
 const before=JSON.stringify(state),mixed=plain(await render(state));expect(JSON.stringify(state)).toBe(before);
 expect(mixed.match(/FLOW OF TITLE & LINK DEED DETAILS/g)).toHaveLength(2);
 expect(mixed).toContain("SCHEDULE 'A'; SCHEDULE 'C'");expect(mixed).toContain("1B. FLOW OF TITLE & LINK DEED DETAILS - SCHEDULE 'B'");
 for(const value of ['101','202','303','First Village','Second Village','Third Village','NALA-A','NALA-B','NALA-C','1111/2020','2222/2020'])expect(mixed).toContain(value);
 expect(mixed.lastIndexOf('FLOW OF TITLE')).toBeLessThan(mixed.indexOf('on account of family necessities'));
 const allShared={...state,saleSharedTitleIds:{second:'shared',third:'shared'}};
 const shared=plain(await render(allShared));expect(shared.match(/FLOW OF TITLE & LINK DEED DETAILS/g)).toHaveLength(1);expect(shared).toContain('1. FLOW OF TITLE & LINK DEED DETAILS');
 expect(shared).not.toContain('2222/2020');expect(shared).not.toContain('3333/2020');
 const sharedHistory=shared.slice(0,shared.indexOf('2. CONSIDERATION'));
 expect(sharedHistory.match(/1111\/2020/g)).toHaveLength(1);
 expect(sharedHistory.match(/02-01-2020/g)).toHaveLength(1);
 expect(sharedHistory).not.toContain('same registered deed referred to above');
 expect(sharedHistory.match(/Registered Deed:/g)).toHaveLength(1);
 for(const value of ['NALA-A','NALA-B','NALA-C',"SCHEDULE 'A'","SCHEDULE 'B'","SCHEDULE 'C'"])expect(shared).toContain(value);
 const separate=plain(await render({...state,saleSharedTitleIds:{}}));expect(separate.match(/FLOW OF TITLE & LINK DEED DETAILS/g)).toHaveLength(3);
 const sameNumber=structuredClone(state);sameNumber.saleSharedTitleIds={};sameNumber.linkRecordsBySchedule.second[0].values.linkDocNo='1111/2020';
 expect(plain(await render(sameNumber)).match(/FLOW OF TITLE & LINK DEED DETAILS/g)).toHaveLength(3);
 expect(()=>withSaleSharedTitles({...state,saleSharedTitleIds:{third:'deleted'}})).toThrow(/shared title document is missing/);
 let draft=newDraft();draft=draftReducer(draft,{type:'sale-shared-title',propertyId:'second',recordId:'shared'});draft=draftReducer(draft,{type:'sale-flow',value:'v16'});
 expect(appStateFor(JSON.parse(JSON.stringify(draft))).saleSharedTitleIds).toEqual({second:'shared'});
},60000);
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
 vi.stubGlobal('fetch',async(url:string)=>({ok:true,arrayBuffer:async()=>{const b=await readFile(url.includes('experimental')?'structured-templates/sale-deed-grouped-experimental-v2.docx':'structured-templates/sale-deed-v16.docx');return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);}}));
 const actualCategory=category==='Semi House'?'Residential':category==='Semi Flat'?'Flat':category;
 const s:AppState={...initialState,deedType:'Sale',saleDocument:'ordinary',saleFlow:'grouped',category:actualCategory,unit:'Sq. Yards',primaryExecutantId:'primary',primaryClaimantId:'primary',form:{...initialState.form,executantName:'Seller Alpha',claimantName:'Buyer One',extentSqYards:'200',extentSqMeters:'167.23',surveyNo:'42',plotNo:'9',bearingHNo:'1-2',village:'Sample',mandal:'Sample',district:'Sample',locality:'Sample',consid:'100000',govtRate:'500',executionDate:'2026-12-18',houseStage:category==='Semi House'?'Semi-finished':'Finished',flatStage:category==='Semi Flat'?'Semi-finished':'Finished',flatNo:'101',flatFloorNo:'First',apartmentName:'Sample',udsSqYards:'50',superBuiltUpAreaSqFt:'1000',parkingAreaSqFt:'100',buildingAge:'5',roofMaterial:'RCC',linkDocNo:'123/2020',linkDocDate:'2020-01-02',linkDocType:'Sale Deed',linkSro:'Sample',linkSroCode:'1001'},saleGroups:[{id:'a',sellerIds:['primary'],parts:[{propertyId:'primary',buyerIds:['primary'],value:'100000'}]}]};
 s.structureDetailsBySchedule={primary:{totalFloors:'2',rows:[{id:'g',floorNo:'Ground',structureType:'R.C.C.',customStructureType:'',stage:'Finished',buildingAge:'5',builtUpAreaSqFt:'900'},{id:'f',floorNo:'First',structureType:'Tin Shed',customStructureType:'',stage:'Finished',buildingAge:'2',builtUpAreaSqFt:'400'}]}};
 expect(saleGroupErrors(s)).toEqual([]);
 const out=await renderGroupedSale(s);expect(out.result.unmapped).toEqual([]);
 const bytes=new Uint8Array(await out.result.blob.arrayBuffer());const zip=await readZip(bytes),xml=new TextDecoder().decode(zip.find(e=>e.name==='word/document.xml')!.data);const text=[...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('');
 const sourceEntries=await readZip(new Uint8Array(await readFile('structured-templates/sale-deed-grouped-experimental-v2.docx'))),sourceXml=new TextDecoder().decode(sourceEntries.find(e=>e.name==='word/document.xml')!.data);
 const plain=(q:string)=>[...q.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('');
 const amountState={...s,saleGroups:[{id:'amount',sellerIds:['primary'],parts:[{propertyId:'primary',buyerIds:['primary'],value:'701000'}]}]};
 const amountOutput=await renderGroupedSale(amountState);
 const amountXml=new TextDecoder().decode((await readZip(new Uint8Array(await amountOutput.result.blob.arrayBuffer()))).find(e=>e.name==='word/document.xml')!.data);
 expect(plain(amountXml).match(/\(Seven Lakh One Thousand Rupees Only\)/g)).toHaveLength(2);
 for(const pattern of [/on account of family necessities/i,/total agreed consideration amount/i]){
  const find=(x:string)=>[...x.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0]).find(p=>pattern.test(plain(p)))!;
  const properties=(x:string)=>x.match(/<w:rPr(?:\s[^>]*)?>[\s\S]*?<\/w:rPr>/g);
  expect(properties(find(amountXml))).toEqual(properties(find(sourceXml)));
 }
 for(const literal of ['SALE DEED','DECLARATION']){
  const original=[...sourceXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0]).find(q=>plain(q)===literal)!;
  const generated=[...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0]).find(q=>plain(q)===literal)!;
  expect(generated.match(/<w:rPr(?:\s[^>]*)?>[\s\S]*?<\/w:rPr>/g)).toEqual(original.match(/<w:rPr(?:\s[^>]*)?>[\s\S]*?<\/w:rPr>/g));
 }
 expect((text.match(/3\. OPERATIVE CLAUSES &amp; COVENANTS|3\. OPERATIVE CLAUSES & COVENANTS/g)||[]).length).toBe(1);
 const propertyHeading=[...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0]).find(q=>plain(q)==='SCHEDULE OF PROPERTY')!;
 expect(propertyHeading).toContain('<w:jc w:val="center"/>');expect(propertyHeading).toContain('<w:b/>');
 expect(text).toContain('SCHEDULE OF PROPERTY');expect(text).not.toMatch(/Belongs to|Vendee(?:s|\/s)?:|Registered as Document No\./);expect(text).toContain('Buyer One');expect(text).not.toContain('PART (1)');expect(text).not.toMatch(/&lt;|CURRENT TEMPLATE REVIEW|undefined|NaN/);
 if(category==='Open Place'){
  const compiled=await renderArtifact(compileDeed({instrumentId:'sale',variantId:'outright-absolute-sale-deed',snapshotHash:'grouped-test',state:s,values:mergeValues(s),schedules:scheduleMergesFor(s),rewrites:rewritesFor(s),unresolvedWarnings:[]}),'docx');
  expect(compiled.manifest.templateVersionId).toBe('sale-grouped-experimental-v2');expect(compiled.result.unmapped).toEqual([]);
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
 const common=plain(mixedXml).match(/AND WHEREAS[^]*?family necessities[^]*?Rupees Only\)\./g);
 expect(common).toHaveLength(1);
 expect(common![0]).toContain('Schedule Properties');expect(common![0]).toContain('6,00,000');
 expect(plain(mixedXml).replace(/&amp;/g,'&')).toContain("1A. FLOW OF TITLE & LINK DEED DETAILS - SCHEDULE 'A' - PART 1");
 expect(plain(mixedXml).replace(/&amp;/g,'&')).toContain("1B. FLOW OF TITLE & LINK DEED DETAILS - SCHEDULE 'A' - PART 2");
 expect(plain(mixedXml).replace(/&amp;/g,'&')).toContain("1C. FLOW OF TITLE & LINK DEED DETAILS - SCHEDULE 'B'");
 expect(plain(mixedXml).lastIndexOf('FLOW OF TITLE')).toBeLessThan(plain(mixedXml).indexOf('on account of family necessities'));
 const operativeParagraphs=[...mixedXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>plain(m[0]));
 const operativeStart=operativeParagraphs.findIndex(t=>/^3\. OPERATIVE CLAUSES/.test(t));
 const operativeEnd=operativeParagraphs.findIndex((t,i)=>i>operativeStart&&/^SCHEDULE/.test(t));
 const commonPoints=operativeParagraphs.slice(operativeStart+1,operativeEnd).map(t=>t.trim()).filter(t=>/^\d+\./.test(t)&&!/following undivided shares:/.test(t)).map(t=>t.replace(/^\d+\.\s*/,'').replace(/\s+/g,' ').toLowerCase());
 expect(new Set(commonPoints).size).toBe(commonPoints.length);
 expect(operativeParagraphs.filter(t=>/^NOW THIS SALE DEED WITNESSETH/.test(t)).length).toBe(1);
 const headingParagraphs=[...mixedXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0]).filter(q=>/^SCHEDULE [“]/.test(plain(q).trim()));
 expect(headingParagraphs.map(q=>plain(q).replace(/&amp;/g,'&'))).toEqual([
  'SCHEDULE “A”:- Property belonging to the Vendor/s, Seller Alpha, hereby conveyed to the Vendee/s, Buyer One & Buyer Two, valued at Rs.3,00,000/-. ',
  'SCHEDULE “B”:- Property belonging to the Vendor/s, Seller Alpha, hereby conveyed to the Vendee/s, Buyer One & Buyer Two, valued at Rs.3,00,000/-. '
 ]);
 const sourceHeading=[...sourceXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0]).find(q=>plain(q).startsWith('SCHEDULE “A”'))!;
 const runProperties=(q:string)=>q.match(/<w:rPr(?:\s[^>]*)?>[\s\S]*?<\/w:rPr>/g);
 for(const heading of headingParagraphs)expect(runProperties(heading)).toEqual(runProperties(sourceHeading));
 const scopedParts=[...mixedXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>plain(m[0]).replace(/&amp;/g,'&')).filter(t=>/^Vendee(?:s|\/s)?:/.test(t)).map(t=>t.replace(/^Vendee(?:s|\/s)?:/,'Vendee/s:'));
 expect(scopedParts).toEqual([]);
 expect(plain(mixedXml)).toContain('Property belonging to the Vendor/s, Seller Alpha');expect(plain(mixedXml)).not.toMatch(/Vendee(?:s|\/s)?:/);expect(plain(mixedXml)).toContain('Registered as Document No.');expect(mixedXml).toContain('PART (2)');expect(mixedXml).toContain('Buyer Two');expect(mixedXml).toContain('6,00,000');
 if(category==='Open Place'){
  const scoped=structuredClone(s);scoped.saleGroups![1].parts[0].buyerIds=['primary'];
  const scopedResult=await renderGroupedSale(scoped);
  const scopedXml=new TextDecoder().decode((await readZip(new Uint8Array(await scopedResult.result.blob.arrayBuffer()))).find(e=>e.name==='word/document.xml')!.data);
  const scopedHeadings=[...scopedXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>plain(m[0]).replace(/&amp;/g,'&')).filter(t=>/^SCHEDULE [“]/.test(t.trim()));
  expect(scopedHeadings[0]).toContain('Buyer One & Buyer Two');
  expect(scopedHeadings[1]).toContain('Vendee/s, Buyer One,');expect(scopedHeadings[1]).not.toContain('Buyer Two');
  await checkEveryWordPart(scopedResult.result.blob,'schedule-local Vendees');
 }
 const oneSchedule=structuredClone(s);oneSchedule.saleGroups=[{...s.saleGroups[0],parts:s.saleGroups.flatMap(g=>g.parts)}];
 const oneScheduleResult=await renderGroupedSale(oneSchedule);
 const oneXml=new TextDecoder().decode((await readZip(new Uint8Array(await oneScheduleResult.result.blob.arrayBuffer()))).find(e=>e.name==='word/document.xml')!.data);
 expect(plain(oneXml).match(/on account of family necessities/g)).toHaveLength(1);
 expect(plain(oneXml)).toContain('purchase the Schedule Property for');
 expect(oneXml).toContain('SCHEDULE OF PROPERTY');expect(oneXml).toContain('PART (3)');expect(plain(oneXml)).not.toMatch(/Belongs to|Vendee(?:s|\/s)?:|Registered as Document No\./);await checkEveryWordPart(oneScheduleResult.result.blob,category+' single schedule multiple parts');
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

it('changes only experimental heading paragraphs, leaving clauses and schedules byte-for-byte intact',()=>{
 const p=(text:string,props='')=>'<w:p><w:pPr>'+props+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="28"/><w:b w:val="0"/></w:rPr><w:t>'+text.replaceAll('&','&amp;')+'</w:t></w:r></w:p>';
 const first=p('3. OPERATIVE CLAUSES & COVENANTS - SCHEDULE A:');
 const second=p('3. OPERATIVE CLAUSES & COVENANTS - SCHEDULE B:');
 const clauseA=p('1. Original Vendor clause A.'),clauseB=p('1. Distinct flat clause B.');
 const scheduleA=p('SCHEDULE “A”:- Belongs to Vendor Alpha.'),scheduleB=p('SCHEDULE “B”:- Belongs to Vendor Beta.');
 const before='<w:body>'+first+clauseA+second+clauseB+scheduleA+scheduleB+'</w:body>';
 const after=formatGroupedSaleHeadings(before,false);
 expect(after).toContain(clauseA);expect(after).toContain(clauseB);expect(after).toContain(scheduleA);expect(after).toContain(scheduleB);
 expect((after.match(/OPERATIVE CLAUSES/g)||[]).length).toBe(1);expect(after).not.toContain('COVENANTS - SCHEDULE');
 expect(after.replace(/<w:p[^>]*>[\s\S]*?OPERATIVE CLAUSES[\s\S]*?<\/w:p>/,'' )).toBe('<w:body>'+clauseA+clauseB+scheduleA+scheduleB+'</w:body>');
 const single=formatGroupedSaleHeadings(p('SCHEDULE OF PROPERTY','<w:jc w:val="left"/><w:ind w:firstLine="720"/>')+clauseA,true);
 expect(single).toContain('<w:jc w:val="center"/>');expect(single).toContain('<w:b/>');expect(single.slice(0,single.indexOf(clauseA))).not.toContain('w:b w:val="0"');expect(single).toContain('<w:sz w:val="28"/>');expect(single).toContain(clauseA);
});

it('prints common points once with consecutive numbers and preserves unique flat clauses, allocations and schedules',()=>{
 const p=(t:string)=>'<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="28"/></w:rPr><w:t>'+t.replaceAll('&','&amp;')+'</w:t></w:r></w:p>';
 const heading=p('3. OPERATIVE CLAUSES & COVENANTS - SCHEDULE A:');
 const intro=p('NOW THIS SALE DEED WITNESSETH AS FOLLOWS:');
 const property=p('SCHEDULE “A”:- Belongs to Alpha');
 const details=p('1. THE VENDOR hereby conveys the property.');
 const allocation=p('2. THE Vendors convey the property in the following undivided shares: Alpha 50%.');
 const input=p('1. FLOW OF TITLE')+details+heading+intro+details+allocation+p('3. Possession is delivered.')+heading+intro+details+allocation+p('2. The Flat has a car parking space.')+property+details;
 const result=deduplicateGroupedSaleClauses(input);
 expect((result.match(/NOW THIS SALE/g)||[]).length).toBe(1);
 expect(result).toContain('5. The Flat has a car parking space.');
 expect((result.match(/following undivided shares/g)||[]).length).toBe(2);
 expect((result.match(/THE VENDOR hereby conveys/g)||[]).length).toBe(3); // title, one operative point, schedule
 expect(result.slice(0,result.indexOf(heading))).toBe(p('1. FLOW OF TITLE')+details);
 expect(result.slice(result.indexOf(property))).toBe(property+details);
 expect(result).toContain('<w:rFonts w:ascii="Times New Roman"/>');
});
