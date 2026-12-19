import {it,expect,vi} from 'vitest';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
vi.mock('./template',()=>({loadSaleDeedTemplate:async()=>new Uint8Array(await readFile('sale-deed-template-v12.docx')),loadTemplate:async(id:string)=>new Uint8Array(await readFile(id.startsWith('sale-grouped-experimental-')?'structured-templates/'+id.replace('sale-grouped-','sale-deed-grouped-')+'.docx':id==='sale-deed-v10'?'sale-deed-template-v10.docx':id==='sale-deed-v12'?'sale-deed-template-v12.docx':'structured-templates/sale-deed-v16.docx'))}));
import {initialState,type AppState} from './logic';
import {renderGroupedSale} from './sale-grouped-template';
import {readZip} from './docx';
const person=(side:string,name:string,relative:string,dob:string,hno:string)=>Object.fromEntries(Object.entries({Name:name,Relation:'S/O',RelativeName:relative,Dob:dob,Gender:'Male',Occupation:'Business',HNo:hno,Locality:'Hanamkonda',Village:'Hanamkonda',Mandal:'Hanamkonda',District:'Hanamkonda',State:'Telangana',PinCode:'506001',Aadhaar:'123456789012',Mobile:'9000000001',Pan:'ABCDE1234F'}).map(([k,v])=>[side+k,v]));
const property={extentSqYards:'200',extentSqMeters:'167.23',surveyNo:'42/1',plotNo:'15',locality:'Teachers Colony',village:'Hanamkonda',mandal:'Hanamkonda',district:'Hanamkonda',propState:'Telangana',pinCode:'506001',sro:'Hanamkonda',districtRegistrar:'Warangal',localAuthorityType:'Municipal Corporation',localBodyName:'Greater Warangal Municipal Corporation',govtRate:'10000',boundaryNorth:'30 Feet Road',boundarySouth:'Plot No.16',boundaryEast:'Plot No.14',boundaryWest:'Plot No.17',nearAdjacent:'Near',nearHNo:'2-4-100'};

import { renderSaleTemplatePilot } from './sale-template-pilot';
import { appStateFor, newDraft } from './source-draft';
const plain=(xml:string)=>[...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
it('audits actual multiparty outputs without changing application logic',async()=>{
 const state:AppState={...initialState,deedType:'Sale',saleDocument:'ordinary',saleFlow:'grouped',category:'Vacant Plot',unit:'Sq. Yards',primaryExecutantId:'primary',primaryClaimantId:'primary',form:{...initialState.form,...property,...person('executant','Ravi Kumar','Mohan Rao','1980-06-15','1-2-10'),...person('claimant','Arun Kumar','Suresh Rao','1990-04-20','3-4-20'),executionDate:'2026-12-18',consid:'2000000',stampPaperMargin:'100',stampPaperCount:'1'},saleGroups:[{id:'a',sellerIds:['primary'],parts:[{propertyId:'primary',buyerIds:['primary'],value:'2000000'}]}],linkRecordsBySchedule:{primary:[{id:'link-a',docNames:[],values:{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:'1234/2015',linkDocDate:'2015-05-12',linkSro:'Hanamkonda',linkSroCode:'2101'}}]},payments:[{id:'pay-a',mode:'rtgs',advance:false,tds:false,amount:'2000000',refNo:'SAMPLE-RTGS-001',bank:'Sample Bank',branch:'Hanamkonda',date:'2026-12-18',payer:'Arun Kumar',payee:'Ravi Kumar'}]};
 state.form={...state.form,...person('executant','Vendor Alpha','Parent Alpha','1980-01-02','11-ALPHA'),...person('claimant','Vendee One','Parent One','1990-01-02','21-ONE'),executantAadhaar:'111122223333',claimantAadhaar:'444455556666',executantPan:'ALPHA1234A',claimantPan:'ONEAB1234C'};
 state.additionalExecutants=[{id:'vendor-b',docNames:[],values:{...person('executant','Vendor Beta','Parent Beta','1982-01-02','12-BETA'),executantAadhaar:'222233334444',executantPan:'BETAA1234B'}},{id:'vendor-c',docNames:[],values:{...person('executant','Vendor Gamma','Parent Gamma','1984-01-02','13-GAMMA'),executantAadhaar:'333344445555',executantPan:'GAMMA1234C'}}];
 state.additionalClaimants=[{id:'vendee-2',docNames:[],values:{...person('claimant','Vendee Two','Parent Two','1992-01-02','22-TWO'),claimantAadhaar:'555566667777',claimantPan:'TWOAB1234D'}},{id:'vendee-3',docNames:[],values:{...person('claimant','Vendee Three','Parent Three','1994-01-02','23-THREE'),claimantAadhaar:'666677778888',claimantPan:'THREE1234E'}}];
 state.additionalSchedules=[{id:'p2',docNames:[],category:'Vacant Plot',unit:'Sq. Yards',values:{...property,plotNo:'92',surveyNo:'92/2',village:'Second Village'}}];
 state.saleGroups=[{id:'a',sellerIds:['primary','vendor-b'],parts:[{propertyId:'primary',buyerIds:['primary','vendee-2'],value:'2000000'}]},{id:'b',sellerIds:['vendor-c'],parts:[{propertyId:'p2',buyerIds:['vendee-3'],value:'1000000'}]}];
 const records=(suffix:string)=>[
  {id:'title-'+suffix,docNames:[],values:{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:'TITLE-'+suffix,linkDocDate:'2020-01-02',linkSro:'Office '+suffix,linkSroCode:suffix==='A'?'1001':'1002'}},
  {id:'title2-'+suffix,docNames:[],values:{linkOption:'linkDoc',linkDocType:'Gift Deed',linkDocNo:'EARLIER-'+suffix,linkDocDate:'2019-02-03',linkSro:'Older Office '+suffix,linkSroCode:suffix==='A'?'2001':'2002'}},
  {id:'nala-'+suffix,docNames:[],values:{linkOption:'nala',nalaOrderNo:'NALA-'+suffix,nalaProceedingDate:'2021-03-04'}},
  {id:'nala2-'+suffix,docNames:[],values:{linkOption:'nala',nalaOrderNo:'NALA-SECOND-'+suffix,nalaProceedingDate:'2022-04-05'}},
  {id:'tax-'+suffix,docNames:[],values:{linkOption:'houseTax',houseTaxReceiptNo:'TAX-'+suffix,taxPaidDate:'2026-01-02',localBodyName:'Council '+suffix}}
 ];
 state.linkRecordsBySchedule={primary:records('A'),p2:records('B')};
 const modes=['rtgs','cheque','dd','upi','cash','housing-loan','through-bank'] as const;
 const basePayment={advance:false,tds:false,amount:'100',refNo:'REF-AUDIT',bank:'Sample Bank',branch:'Sample Branch',date:'2026-12-18'};
 const reports:any[]=[];await mkdir('output/multiparty-audit',{recursive:true});
 async function inspect(id:string,s:AppState,grouped:boolean){
  const before=JSON.stringify(s);
  const output=grouped?await renderGroupedSale(s):await renderSaleTemplatePilot(new Uint8Array(await readFile('structured-templates/sale-deed-v16.docx')),s);
  expect(JSON.stringify(s)).toBe(before);expect(output.result.unmapped).toEqual([]);
  const bytes=new Uint8Array(await output.result.blob.arrayBuffer()),entries=await readZip(bytes),xml=new TextDecoder().decode(entries.find(e=>e.name==='word/document.xml')!.data);
  const paragraphs=[...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>plain(m[0])).filter(Boolean);
  const full=paragraphs.join('\n');expect(full).not.toMatch(/<[^<>]+>|undefined|NaN/);
  const title=full.indexOf('1. FLOW OF TITLE');const opening=full.slice(0,title);
  const recitals=paragraphs.filter(p=>/^(Registered Deed|Nala Order|Property Tax|SCHEDULE|Vendee|RTGS|Cheque:|Demand Draft:|UPI\/Online:|Cash:|Housing Loan:|Through Bank:)/i.test(p));
  const identityTokens=['Vendor Alpha','Parent Alpha','1111 2222 3333','ALPHA1234A','Vendor Beta','Parent Beta','2222 3333 4444','BETAA1234B','Vendor Gamma','Parent Gamma','3333 4444 5555','GAMMA1234C','Vendee One','Parent One','4444 5555 6666','ONEAB1234C','Vendee Two','Parent Two','5555 6666 7777','TWOAB1234D','Vendee Three','Parent Three','6666 7777 8888','THREE1234E'];
  const missingOpening=identityTokens.filter(token=>!opening.includes(token));
  reports.push({id,missingOpening,recitals,unmapped:output.result.unmapped});
  await writeFile('output/multiparty-audit/'+id+'.txt',full);await writeFile('output/multiparty-audit/'+id+'.docx',bytes);
 }
 state.payments=modes.map((mode,i)=>({...basePayment,id:'explicit-'+mode,mode,payer:'Vendee One & Vendee Two',payee:'Vendor Alpha & Vendor Beta',refNo:'EXPLICIT-'+i}));
 await inspect('grouped-explicit-payments',state,true);await inspect('v16-explicit-payments',state,false);
 state.payments=modes.map((mode,i)=>({...basePayment,id:'blank-'+mode,mode,payer:'',payee:'',refNo:'BLANK-'+i}));
 await inspect('grouped-blank-payments',state,true);await inspect('v16-blank-payments',state,false);
 state.payments=[{...basePayment,id:'ids-only',mode:'rtgs',payer:'',payee:'',payerPartyIds:'vendee-2,vendee-3',payeePartyIds:'vendor-b,vendor-c'}];
 await inspect('grouped-payment-ids-only',state,true);
 state.payments=[{...basePayment,id:'stale',mode:'rtgs',payer:'Old Vendee Name',payee:'Old Vendor Name',payerPartyIds:'vendee-2',payeePartyIds:'vendor-b'}];
 await inspect('grouped-payment-saved-text',state,true);
 const identity={Relation:'S/O',RelativeName:'Parent Attorney',Dob:'1975-01-02',Occupation:'Business',HNo:'99',Village:'Sample',Mandal:'Sample',District:'Sample',State:'Telangana',PinCode:'500001',Aadhaar:'777788889999',Name:'Attorney Delta'};
 for(const mode of ['gpa','agpa','undivided'] as const){state.saleDocument=mode;state.saleAuthority={documentNo:'AUTH-ONE',documentDate:'2020-01-02',bookNumber:'1',sro:'Authority Office',sroCode:'3001',adjustedAmount:'500',attorneys:[{id:'attorney',principalIds:['primary','vendor-b','vendor-c'],values:identity}]};await inspect('grouped-'+mode,state,true);await inspect('v16-'+mode,state,false);}
 state.saleDocument='ordinary';
 const single=structuredClone(state);single.saleGroups=[{...state.saleGroups![0],sellerIds:['primary','vendor-b','vendor-c'],parts:state.saleGroups!.flatMap(g=>g.parts)}];
 await inspect('grouped-single-schedule-distinct-vendees',single,true);
 const entity=structuredClone(state);entity.form={...entity.form,executantName:'',executantPartyType:'Company',executantEntityName:'Entity Alpha Limited',executantEntityAddress:'11 Corporate Road',executantEntityPan:'ENTITY1234A',claimantName:'',claimantPartyType:'Company',claimantEntityName:'Entity One Limited',claimantEntityAddress:'22 Corporate Road',claimantEntityPan:'ENTITY1234B'};
 await inspect('grouped-entity-parties',entity,true);
 await writeFile('output/multiparty-audit/report.json',JSON.stringify(reports,null,2));
 console.log('Generated '+reports.length+' actual Word audit cases; opening missing tokens:',reports.map(r=>[r.id,r.missingOpening]));
},120000);
