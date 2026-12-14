import {createServer} from 'node:http';
import {createProxyHandler} from '../proxy.mjs';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { loadEnv } from 'vite';

const origin = process.env.STUDIO_QA_ORIGIN || 'http://127.0.0.1:5184';
const browser = await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs: ['--headless=old'], args: ['--headless=new'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors = [];
let assertionsPassed = false;
let tearingDown = false;
process.on('unhandledRejection', (error) => {
  // Chromium can reject an unfinished iframe target while Playwright closes it.
  // App errors and failures before all assertions finish still fail the run.
  if (assertionsPassed && tearingDown && error?.name === 'TargetClosedError') return;
  console.error(error);
  process.exitCode = 1;
});
page.on('pageerror', (error) => errors.push(error.message));
page.on('console',message=>{if(message.type()==='error') console.log('Browser console',message.text());});
page.on('requestfailed',request=>console.log('Request failed',request.url(),request.failure()));
const drafts = new Map();
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'partition-qa@example.test',
  email_confirmed_at: new Date().toISOString(),
  user_metadata: {},
  app_metadata: { provider: 'email' },
  created_at: new Date().toISOString(),
};
await context.route('https://*.supabase.co/**', async (route) => {
  const url = new URL(route.request().url());
  let result = [];
  if (url.pathname.endsWith('/user')) result = user;
  if (url.pathname.includes('is_account_admin')) result = false;
  if (url.pathname.includes('save_account_draft')) {
    const body = route.request().postDataJSON();
    drafts.set(body.draft_id, {
      id: body.draft_id,
      kind: body.draft_kind,
      body: body.draft_body,
      revision: (body.expected_revision || 0) + 1,
    });
    result = (body.expected_revision || 0) + 1;
  } else if (url.pathname.includes('account_drafts')) result = [...drafts.values()].filter(row => url.searchParams.get('kind') === `eq.${row.kind}`);
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(result),
  });
});

const rt=await loadTemplateRuntime();let liveServer,liveOrigin;
if(process.env.SALE_V14_LIVE_EXTRACTION==='1'){
 const env=loadEnv('production',process.cwd(),'');
 const handler=createProxyHandler(()=>({anthropicApiKey:env.ANTHROPIC_API_KEY,geminiApiKey:env.GEMINI_API_KEY,extractionProvider:env.EXTRACTION_PROVIDER||'anthropic',geminiModel:env.GEMINI_MODEL||'gemini-3.6-flash',draftModel:env.DRAFT_MODEL||'claude-sonnet-4-6'}));
 liveServer=createServer((req,res)=>handler(req,res,()=>{res.writeHead(404);res.end();}));await new Promise(done=>liveServer.listen(0,'127.0.0.1',done));liveOrigin='http://127.0.0.1:'+liveServer.address().port;
}
const output=liveOrigin?'tmp/sale-v14-live':'tmp/sale-v14-browser';await mkdir(output,{recursive:true});const results=[];
async function seed(id,step=9){
 drafts.clear();const category=id.endsWith('-commercial')?'Commercial':id.endsWith('-agricultural')?'Agricultural land':undefined;const state=rt.sampleState(category?id.split('-')[0]+(category==='Commercial'?'-house-finished':'-plot'):id);if(category)state.category=category;state.deedType='Sale';
 const d=rt.newDraft();d.step=step;d.variantId=state.saleDocument==='gpa'?'sale-deed-by-gpa-holder':state.saleDocument==='agpa'?'sale-through-existing-agpa':'outright-absolute-sale-deed';d.saleAuthority=state.saleAuthority;d.structureDetailsBySchedule=state.structureDetailsBySchedule||{};
  for(const [field,value] of Object.entries({...state.form,category:state.category})){const role=field.startsWith('executant')?'executant':field.startsWith('claimant')?'claimant':'property';d.manual[role+'|primary|'+field]=value;}
  const payment='payment-v14';d.paymentIds=[payment];for(const [field,value] of Object.entries({mode:'cash',amount:'1500000'}))d.manual['payment|'+payment+'|'+field]=value;
  for(const [record,values] of Object.entries({
   previous:{linkOption:'previousRegisteredDeed',previousLinkDocType:'Sale Deed',previousLinkDocNo:'BROWSER-PREVIOUS',previousLinkDocDate:'2015-03-04',previousLinkSro:'Previous Office',previousLinkSroCode:'P111'},
   earlier:{linkOption:'earlierRegisteredDeed',earlierLinkDocType:'Gift Deed',earlierLinkDocNo:'BROWSER-EARLIER',earlierLinkDocDate:'2010-05-06',earlierLinkSro:'Earlier Office',earlierLinkSroCode:'E222'},
   joint:{linkOption:'jointAcquisition',otherOriginalJointPurchasers:'Browser Original Owner',originalAcquisitionExtent:'400',historicalVendorShare:'one half',historicalVendorShareExtent:'200'},
   rera:{linkOption:'rera',reraRegistrationNo:'BROWSER-RERA',reraRegistrationDate:'2021-07-08'}
  })) {d.linkPropertyRecords[record]='primary';for(const [field,value] of Object.entries(values))d.manual['link|'+record+'|'+field]=value;}
  const saved={id:d.id,name:'V14 QA '+id,updatedAt:new Date().toISOString(),claimantNames:['V14 QA'],deedType:'Sale',draft:d,sourceFiles:{},planDrafts:{},referencePlanDrafts:{},selectedPlanSvgs:{},extraPartyRecords:{executant:[],claimant:[]},templateMode:'built-in',customTemplate:null};drafts.set(d.id,{id:d.id,kind:'deed',body:saved,revision:1});return d.id;
}
async function open(){await page.reload();await page.getByRole('button',{name:'Continue / Edit'}).first().click();}
async function download(id){
 const pending=page.waitForEvent('download',{timeout:60000});
 await page.getByRole('button',{name:/Download English/}).click();
 const anyway=page.getByRole('button',{name:'Download Anyway',exact:true});
 await Promise.race([anyway.waitFor({state:'visible',timeout:10000}).then(()=>anyway.click()).catch(()=>{}),pending]);
 const file=await pending;assert.equal(await file.failure(),null);const path=output+'/'+id+'.docx';await file.saveAs(path);
 const text=await rt.docxToText(new Uint8Array(await readFile(path)));
 for(const value of ['BROWSER-PREVIOUS','BROWSER-EARLIER','BROWSER-RERA','Browser Original Owner','04-03-2015','06-05-2010','08-07-2021'])assert(text.includes(value),id+': missing '+value);
 assert.doesNotMatch(text,/<[^<>]+>|CURRENT TEMPLATE REVIEW|Word details draft|conveies/);
 results.push({id,passed:true});
}
try{
 await page.goto(origin);const env=loadEnv('production',process.cwd(),'VITE_');const storageKey='sb-'+new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]+'-auth-token';
 await page.evaluate(({storageKey,user})=>localStorage.setItem(storageKey,JSON.stringify({access_token:'qa-local-session',refresh_token:'qa-local-refresh',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+86400,user})),{storageKey,user});await page.reload();
 await seed('ordinary-plot',1);await open();
 for(const option of ['Previous Registered Deed','Earlier Registered Deed','Historical Joint Acquisition','RERA Registration Details']){
  await page.getByRole('button',{name:'+ Add document',exact:true}).click();await page.getByRole('button',{name:option,exact:true}).click();await page.getByRole('button',{name:'Continue with 1 document',exact:true}).click();
  assert(await page.getByRole('region',{name:option+' 2',exact:true}).count());
 }
 const card=page.locator('[data-record-id="previous"]');await card.locator('button[aria-expanded]').click();
 await card.locator('[data-deed-field="previousLinkDocNo"] input').fill('BROWSER-PREVIOUS-EDITED');
 await card.locator('button[aria-expanded]').click();assert.equal(await card.locator('[data-deed-field="previousLinkDocNo"] input').inputValue(),'BROWSER-PREVIOUS-EDITED');
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:output+'/options-mobile.png',fullPage:true});
 await page.reload();await page.getByRole('button',{name:'Continue / Edit'}).first().click();assert.equal(await page.locator('[data-record-id="previous"] [data-deed-field="previousLinkDocNo"] input').inputValue(),'BROWSER-PREVIOUS-EDITED');results.push({id:'options-edit-save-reopen-mobile',passed:true});
 await page.setViewportSize({width:1440,height:1000});
 const uploadFixtures={
  previousRegisteredDeed:{previousLinkDocType:'Sale Deed',previousLinkDocNo:'UPLOADED-PREVIOUS',previousLinkDocDate:'2014-02-03',previousLinkSro:'Uploaded Previous Office',previousLinkSroCode:'UP111'},
  earlierRegisteredDeed:{earlierLinkDocType:'Gift Deed',earlierLinkDocNo:'UPLOADED-EARLIER',earlierLinkDocDate:'2009-04-05',earlierLinkSro:'Uploaded Earlier Office',earlierLinkSroCode:'UE222'},
  jointAcquisition:{otherOriginalJointPurchasers:'Uploaded Original Co Owner',originalAcquisitionExtent:'600',historicalVendorShare:'one third',historicalVendorShareExtent:'200'},
  rera:{reraRegistrationNo:'UPLOADED-RERA',reraRegistrationDate:'2022-06-07'},
 };
 await page.route('**/api/anthropic/v1/messages',async route=>{
  if(liveOrigin){const response=await fetch(liveOrigin+'/api/anthropic/v1/messages',{method:'POST',headers:{'content-type':'application/json','anthropic-version':'2023-06-01'},body:route.request().postData()});await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});return;}
  const body=route.request().postDataJSON(),text=body.messages[0].content.filter(c=>c.type==='text').map(c=>c.text).join('\n'),schema=body.tools[0].input_schema.properties;
  let data;
  if(schema.pages)data={pages:[...new Set([...text.matchAll(/SOURCE PAGE (\d+):/g)].map(m=>Number(m[1])))].map(number=>({number,text,kind:'deed',drawing:false}))};
  else {const key=Object.keys(uploadFixtures).find(key=>text.includes(key+' fixture')),fields=schema.candidates.items.properties.field.enum;
   data={candidates:Object.entries(uploadFixtures[key]||{}).filter(([field])=>fields.includes(field)).map(([field,value])=>({field,value,role:'link',record:'primary',quote:field+': '+value,region:'Printed source label',page:1,historical:false,handwritten:false})),plan:null,notes:[]};}
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:'v14-extraction-test',type:'message',role:'assistant',model:body.model,content:[{type:'tool_use',id:'tool_v14',name:'record_transcription',input:data}],stop_reason:'end_turn',stop_sequence:null,usage:{input_tokens:1,output_tokens:1}})});
 });
 for(const [option,fields]of Object.entries(uploadFixtures)){
  console.log((liveOrigin?'LIVE':'CONTROLLED')+' upload '+option);const card=page.locator('[data-title-point="'+option+'"]').last();await card.locator('button[aria-expanded]').click();
  await card.locator('input[type=file]').setInputFiles({name:option+'.txt',mimeType:'text/plain',buffer:Buffer.from(option+' fixture\n'+Object.entries(fields).map(([k,v])=>k+': '+v).join('\n'))});
  const id=await card.getAttribute('data-record-id');const first=Object.keys(fields)[0];
  let ready=false;
  for(let attempt=0;attempt<180;attempt++){
   const confirm=page.getByRole('button',{name:'Confirm and use value',exact:true});
   if(await confirm.isVisible()) {await confirm.click();continue;}
   ready=true;for(const [field,value]of Object.entries(fields)){const input=card.locator('[data-deed-field="'+field+'"] input');if(await input.count() && !(await input.inputValue()).startsWith(value))ready=false;}
   if(ready)break;await page.waitForTimeout(300);
  }
  assert(ready,'Upload did not fill '+option);
  const close=page.getByRole('button',{name:'Close',exact:true});if(await close.isVisible())await close.click();
 }
 await page.waitForTimeout(1600);await page.reload();await page.getByRole('button',{name:'Continue / Edit'}).first().click();
 for(const [option,fields]of Object.entries(uploadFixtures))for(const [field,value]of Object.entries(fields)){
  const input=page.locator('[data-title-point="'+option+'"]').last().locator('[data-deed-field="'+field+'"] input');
  if(await input.count())assert((await input.inputValue()).startsWith(value),field+': expected '+value+', received '+await input.inputValue());
 }
 await page.getByRole('navigation',{name:'Deed steps'}).getByRole('button',{name:/Generate Deed/}).click();await download('uploaded-history');
 const uploaded=await rt.docxToText(new Uint8Array(await readFile(output+'/uploaded-history.docx')));for(const value of ['UPLOADED-PREVIOUS','UPLOADED-EARLIER','UPLOADED-RERA','Uploaded Original Co Owner'])assert(uploaded.includes(value),value);
 if(!process.env.SALE_V14_UPLOAD_ONLY)for(const [id] of [...rt.saleMatrixCases,...['ordinary','gpa','agpa'].flatMap(mode=>[[mode+'-commercial'],[mode+'-agricultural']])]){await seed(id);await open();await download(id);console.log('PASS browser '+id);}
 assert.deepEqual(errors,[]);await writeFile(output+'/report.json',JSON.stringify({cases:results,errors},null,2));assertionsPassed=true;console.log('PASS '+results.length+' browser cases');
}catch(error){await page.screenshot({path:output+'/failure.png',fullPage:true});console.log((await page.locator('body').innerText()).slice(-3500));throw error;}finally{tearingDown=true;await browser.close();if(liveServer){liveServer.closeAllConnections();await new Promise(done=>liveServer.close(done));}}
