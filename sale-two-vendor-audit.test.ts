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

it('traces two Vendors with independent titles and two Vendees through actual Word output',async()=>{
 const state:AppState={...initialState,deedType:'Sale',saleDocument:'ordinary',saleFlow:'grouped',category:'Vacant Plot',unit:'Sq. Yards',primaryExecutantId:'primary',primaryClaimantId:'primary',form:{...initialState.form,...property,...person('executant','Ravi Kumar','Mohan Rao','1980-06-15','1-2-10'),...person('claimant','Arun Kumar','Suresh Rao','1990-04-20','3-4-20'),executionDate:'2026-12-18',consid:'2000000',stampPaperMargin:'100',stampPaperCount:'1'},saleGroups:[{id:'a',sellerIds:['primary'],parts:[{propertyId:'primary',buyerIds:['primary'],value:'2000000'}]}],linkRecordsBySchedule:{primary:[{id:'link-a',docNames:[],values:{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:'1234/2015',linkDocDate:'2015-05-12',linkSro:'Hanamkonda',linkSroCode:'2101'}}]},payments:[{id:'pay-a',mode:'rtgs',advance:false,tds:false,amount:'2000000',refNo:'SAMPLE-RTGS-001',bank:'Sample Bank',branch:'Hanamkonda',date:'2026-12-18',payer:'Arun Kumar',payee:'Ravi Kumar'}]};
 state.form={...state.form,...person('executant','Vendor Alpha','Parent Alpha','1980-01-02','11-ALPHA'),...person('claimant','Vendee One','Parent One','1990-01-02','21-ONE'),executionDate:'2026-12-18',consid:'3000000',extentSqYards:'200',plotNo:'15',surveyNo:'42/1'};
 state.additionalExecutants=[{id:'vendor-b',docNames:[],values:person('executant','Vendor Beta','Parent Beta','1982-01-02','12-BETA')}];
 state.additionalClaimants=[{id:'vendee-2',docNames:[],values:person('claimant','Vendee Two','Parent Two','1992-01-02','22-TWO')}];
 state.additionalSchedules=[{id:'p2',docNames:[],category:'Vacant Plot',unit:'Sq. Yards',values:{...property,extentSqYards:'150',extentSqMeters:'125.42',plotNo:'92',surveyNo:'92/2',village:'Second Town',boundaryNorth:'Road Beta',boundarySouth:'Land Beta',boundaryEast:'Plot Beta',boundaryWest:'Canal Beta'}}];
 const rec=(suffix:string)=>[
  {id:'title-'+suffix,docNames:[],values:{linkOption:'linkDoc',linkDocType:'Sale Deed',linkDocNo:suffix==='A'?'1111/2020':'2222/2021',linkDocDate:suffix==='A'?'2020-01-02':'2021-03-04',linkSro:suffix==='A'?'Office Alpha':'Office Beta',linkSroCode:suffix==='A'?'1001':'2002'}},
  {id:'nala-'+suffix,docNames:[],values:{linkOption:'nala',nalaOrderNo:'NALA-'+suffix,nalaProceedingDate:suffix==='A'?'2022-01-02':'2023-03-04'}},
  {id:'tax-'+suffix,docNames:[],values:{linkOption:'houseTax',houseTaxReceiptNo:'TAX-'+suffix,taxPaidDate:'2026-01-02',localBodyName:'Council '+suffix}}
 ];
 state.linkRecordsBySchedule={primary:rec('A'),p2:rec('B')};
 state.saleGroups=[{id:'a',sellerIds:['primary'],parts:[{propertyId:'primary',buyerIds:['primary'],value:'2000000'}]},{id:'b',sellerIds:['vendor-b'],parts:[{propertyId:'p2',buyerIds:['vendee-2'],value:'1000000'}]}];
 const pay={mode:'rtgs' as const,advance:false,tds:false,bank:'Sample Bank',branch:'Sample Branch',date:'2026-12-18'};
 state.payments=[{...pay,id:'pay-a',amount:'2000000',refNo:'PAY-A',payer:'Vendee One',payee:'Vendor Alpha'},{...pay,id:'pay-b',amount:'1000000',refNo:'PAY-B',payer:'Vendee Two',payee:'Vendor Beta'}];
 await mkdir('output/two-vendor-trace',{recursive:true});const report:any[]=[];
 async function inspect(name:string,s:AppState,grouped=true){
  const before=JSON.stringify(s);const out=grouped?await renderGroupedSale(s):await renderSaleTemplatePilot(new Uint8Array(await readFile('structured-templates/sale-deed-v16.docx')),s);
  expect(JSON.stringify(s)).toBe(before);expect(out.result.unmapped).toEqual([]);
  const bytes=new Uint8Array(await out.result.blob.arrayBuffer());const xml=new TextDecoder().decode((await readZip(bytes)).find(e=>e.name==='word/document.xml')!.data);
  const paras=[...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>plain(m[0])).filter(Boolean);
  const text=paras.join('\n');expect(text).not.toMatch(/<[^<>]+>|undefined|NaN/);
  await writeFile('output/two-vendor-trace/'+name+'.docx',bytes);await writeFile('output/two-vendor-trace/'+name+'.txt',text);
  report.push({name,paragraphs:paras,unmapped:out.result.unmapped});
 }
 await inspect('01-independent-vendor-vendee-properties',state);
 await inspect('02-v16-independent-properties',state,false);
 const both=structuredClone(state);both.saleGroups!.forEach(g=>g.parts.forEach(p=>p.buyerIds=['primary','vendee-2']));both.payments.forEach(p=>p.payer='Vendee One & Vendee Two');await inspect('03-both-vendees-buy-each-schedule',both);
 const blank=structuredClone(state);blank.payments.forEach(p=>{p.payer='';p.payee='';});await inspect('04-payment-names-blank',blank);
 const groupedTogether=structuredClone(state);groupedTogether.saleGroups=[{id:'a',sellerIds:['primary','vendor-b'],parts:state.saleGroups!.flatMap(g=>g.parts)}];await inspect('05-single-schedule-separate-parts',groupedTogether);
 const oneProperty=structuredClone(state);oneProperty.additionalSchedules=[];oneProperty.linkRecordsBySchedule={primary:[...rec('A'),...rec('B')]};oneProperty.saleGroups=[{id:'a',sellerIds:['primary','vendor-b'],parts:[{propertyId:'primary',buyerIds:['primary','vendee-2'],value:'3000000'}]}];await inspect('06-two-vendors-two-titles-one-property',oneProperty);
 const identity={Name:'Attorney Delta',Relation:'S/O',RelativeName:'Parent Delta',Dob:'1975-01-02',Occupation:'Business',HNo:'99',Village:'Sample',Mandal:'Sample',District:'Sample',State:'Telangana',PinCode:'500001',Aadhaar:'777788889999'};
 for(const mode of ['gpa','agpa','undivided'] as const){const variant=structuredClone(state);variant.saleDocument=mode;variant.saleAuthority={documentNo:'AUTH-ONE',documentDate:'2020-01-02',bookNumber:'1',sro:'Authority Office',sroCode:'3001',adjustedAmount:'500',attorneys:[{id:'attorney',principalIds:['primary','vendor-b'],values:identity}]};await inspect('07-'+mode+'-independent-properties',variant);}
 await writeFile('output/two-vendor-trace/report.json',JSON.stringify(report,null,2));console.log('Produced '+report.length+' Word traces.');
},120000);
