import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { loadEnv } from 'vite';

const origin = process.env.STUDIO_QA_ORIGIN || 'http://127.0.0.1:5173';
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
let saveCalls=0;const drafts = new Map();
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
    saveCalls++;const body = route.request().postDataJSON();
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

const rt=await loadTemplateRuntime();
await mkdir('tmp/performance-review',{recursive:true});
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
try {
await page.goto(origin);const env=loadEnv('production',process.cwd(),'VITE_');const storageKey='sb-'+new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]+'-auth-token';await page.evaluate(({storageKey,user})=>localStorage.setItem(storageKey,JSON.stringify({access_token:'qa-local-session',refresh_token:'qa-local-refresh',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+86400,user})),{storageKey,user});
const cdp=await context.newCDPSession(page);const reports=[];
for(const scenario of [{name:'one-draft',count:1,properties:1},{name:'50-saved-drafts',count:50,properties:1},{name:'10-properties',count:1,properties:10}]){
 const id=await seed('ordinary-plot',0);const initial=drafts.get(id);for(let i=1;i<scenario.count;i++){const copy=structuredClone(initial);copy.id=crypto.randomUUID();copy.body.id=copy.id;copy.body.draft.id=copy.id;drafts.set(copy.id,copy);}
 const d=initial.body.draft;for(let i=1;i<scenario.properties;i++){const rid='property-'+i;d.propertyIds.push(rid);for(const [k,v] of Object.entries({...d.manual}))if(k.startsWith('property|primary|'))d.manual[k.replace('property|primary|','property|'+rid+'|')]=v;}
 await open();await page.waitForTimeout(1500);saveCalls=0;
 await cdp.send('Profiler.enable');await cdp.send('Profiler.start');
 await page.evaluate(()=>{window.clickTimes=[];window.longTasks=[];new PerformanceObserver(list=>window.longTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({type:'longtask',buffered:false});});
 for(const step of ['Link Deed & Enclosures','Jurisdiction','Property Schedules','Market Value','Executant Details','Claimant Details','Deed setup','Link Deed & Enclosures','Deed setup']){
 const time=await page.evaluate(async label=>{const button=[...document.querySelectorAll('.workflow-steps button')].find(b=>b.querySelector('strong')?.textContent===label);if(!button)return {label,error:'missing'};const start=performance.now();button.click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {label,ms:Math.round(performance.now()-start),step:document.querySelector('.shell')?.dataset.step};},step);reports.push({scenario:scenario.name,...time});await page.waitForTimeout(100);
 }
 const {profile}=await cdp.send('Profiler.stop');await writeFile('tmp/performance-review/'+scenario.name+'-'+new URL(origin).port+'.cpuprofile',JSON.stringify(profile));const top=new Map();for(let i=0;i<profile.samples.length;i++){const n=profile.nodes.find(n=>n.id===profile.samples[i]);const k=n.callFrame.functionName+' '+n.callFrame.url.split('/').pop()+':'+(n.callFrame.lineNumber+1);top.set(k,(top.get(k)||0)+(profile.timeDeltas[i]||0)/1000);}console.log(scenario.name,'saveCalls',saveCalls,'top CPU ms', [...top].sort((a,b)=>b[1]-a[1]).slice(0,18));console.log('measurements',reports.filter(r=>r.scenario===scenario.name));console.log('long tasks',await page.evaluate(()=>window.longTasks.filter(e=>e.duration>50)));
}
await writeFile('tmp/performance-review/report-'+new URL(origin).port+'.json',JSON.stringify(reports,null,2));
}finally{await browser.close();}
