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
let saveDelay=0;let saveCalls=0;const drafts = new Map();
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
    saveCalls++;if(saveDelay)await new Promise(r=>setTimeout(r,saveDelay));const body = route.request().postDataJSON();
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
await seed('ordinary-plot',0);await open();await page.waitForTimeout(1500);saveCalls=0;saveDelay=600;
for(const label of ['Link Deed & Enclosures','Jurisdiction','Market Value','Executant Details','Claimant Details','Deed setup'])await page.evaluate(async label=>{[...document.querySelectorAll('.workflow-steps button')].find(b=>b.querySelector('strong')?.textContent===label).click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},label);
const start=Date.now();await page.locator('.new-deed').click();await page.waitForFunction(()=>document.querySelector('.setup-step .property-type-control select')?.value===''&&!document.querySelector('.new-deed')?.disabled);console.log(JSON.stringify({simulatedSaveLatency:saveDelay,newDeedWaitMs:Date.now()-start,saveCalls}));
}finally{await browser.close();}