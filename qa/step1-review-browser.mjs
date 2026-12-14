import {loadTemplateRuntime} from '../template-runtime-loader.mjs';
import {mkdir} from 'node:fs/promises';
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

const rt=await loadTemplateRuntime();
await mkdir('tmp/step1-review',{recursive:true});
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
 const type=()=>page.locator('.setup-step .property-type-control select');
 const summary=page.getByRole('region',{name:'Selection summary'});
 const deletion=()=>page.locator('.setup-delete-area button');
 const dialog=()=>page.getByRole('dialog',{name:/Delete Schedule/});
 const id=await seed('ordinary-plot',0);await open();
 await page.getByText('Changing type updates the applicable fields. Saved details are kept.',{exact:true}).waitFor();
 await summary.getByRole('button',{name:/Edit deed type/}).click();assert.equal(await page.locator('#setup-instrument').evaluate(el=>el===document.activeElement),true);
 await summary.getByRole('button',{name:/Edit draft form/}).click();assert.equal(await page.locator('#setup-variant').evaluate(el=>el===document.activeElement),true);
 await summary.getByRole('button',{name:/Edit property type/}).click();assert.equal(await type().evaluate(el=>el===document.activeElement),true);
 const original=await type().inputValue();const savedValues={...drafts.get(id).body.draft.manual};await type().selectOption('Open Place');await type().selectOption(original);
 await page.waitForTimeout(1200);for(const [key,value] of Object.entries(savedValues))assert.equal(drafts.get(id).body.draft.manual[key],value,'retained '+key);
 await page.getByRole('button',{name:'+ Add another property',exact:true}).click();
 await page.getByRole('button',{name:'Schedule 2: Choose property type'}).click();assert.equal(await type().evaluate(el=>el===document.activeElement),true);
 await type().selectOption({label:'Semi-finished House'});
 await page.locator('.setup-manage summary').click();await page.getByRole('button',{name:'Move Schedule 2 up',exact:true}).click();
 assert.match(await page.locator('.setup-schedule-chip[aria-pressed=true]').innerText(),/Schedule 1.*Semi-finished House/s);
 await page.getByRole('button',{name:'Move Schedule 1 down',exact:true}).focus();await page.keyboard.press('Enter');
 assert.match(await page.locator('.setup-schedule-chip[aria-pressed=true]').innerText(),/Schedule 2/s);
 await page.locator('.setup-schedule-chip').first().click();assert.equal(await type().inputValue(),original);await page.locator('.setup-schedule-chip').last().click();
 for(const width of [1440,390,320]) {await page.setViewportSize({width,height:900});await type().scrollIntoViewIfNeeded();await page.screenshot({path:'tmp/step1-review/after-'+width+'.png',fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow '+width);if(width<700)assert.equal(await type().evaluate(el=>getComputedStyle(el).fontSize),'16px');}
 await deletion().click();await dialog().waitFor();assert.equal(await dialog().getByRole('button',{name:'Cancel',exact:true}).evaluate(el=>el===document.activeElement),true);
 await page.keyboard.press('Shift+Tab');assert.equal(await page.evaluate(()=>document.activeElement.closest('dialog')!==null),true);await page.keyboard.press('Tab');await page.keyboard.press('Escape');await dialog().waitFor({state:'hidden'});await page.waitForFunction(()=>document.activeElement?.matches('.setup-delete-area button'),null,{timeout:5000});
 console.log('Escape passed');await deletion().click();await dialog().getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await page.locator('.setup-schedule-chip').count(),2);
 await deletion().click();await dialog().getByRole('button',{name:'Delete Schedule 2',exact:true}).click();assert.equal(await page.locator('.setup-schedule-chip').count(),0);assert.equal(await type().inputValue(),original);
 await deletion().click();await dialog().getByText(/A blank property schedule will remain/).waitFor();await dialog().getByRole('button',{name:'Delete Schedule 1',exact:true}).click();assert.equal(await type().inputValue(),'');
 console.log('Deletion passed');
 // Incomplete restored draft: a house without its applicable stage remains editable.
 const incomplete=await seed('ordinary-plot',0);const d=drafts.get(incomplete).body.draft;d.manual['property|primary|category']='Residential';delete d.manual['property|primary|houseStage'];await open();await page.getByRole('button',{name:'+ Add another property',exact:true}).click();await page.getByRole('button',{name:'Schedule 1: Choose applicable stage'}).click();assert.equal(await type().inputValue(),'');
 console.log('Incomplete passed');
 const long=await seed('ordinary-plot',0);const longDraft=drafts.get(long).body.draft;longDraft.propertyIds=['long-property'];longDraft.activePropertyId='long-property';longDraft.manual['property|long-property|category']='Very long saved property description with identifiers and a name that needs to wrap comfortably on mobile';await open();
 await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);await type().scrollIntoViewIfNeeded();await page.screenshot({path:'tmp/step1-review/long-name-mobile.png'});
 for(const instrument of ['sale','gift','power_of_attorney','reconveyance','release','partition','agreement_of_sale']) {
   await page.locator('#setup-instrument').selectOption(instrument);await page.locator('.navigation button.primary').filter({hasText:'Continue to Link Deed & Enclosures'}).waitFor();
   if(instrument==='gift') {await page.locator('#setup-variant').selectOption('municipal-gift');await page.locator('.setup-municipal-guidance').waitFor();await page.locator('.navigation button.primary').filter({hasText:'Continue to Link Deed & Enclosures'}).waitFor();}
   if(instrument==='partition')await page.locator('#setup-partition').waitFor();
 }
 await page.locator('.navigation button.primary').click();await page.getByRole('heading',{name:'Link Deed & Enclosures',exact:true}).waitFor();await page.locator('.navigation button.primary').filter({hasText:'Next step'}).waitFor();
 assert.deepEqual(errors,[]);console.log('PASS desktop/mobile 320/390/1440; summary focus, type changes, incomplete draft, switching, keyboard reorder, modal focus/Escape/cancel/confirm, final reset, instrument destinations and unchanged later labels.');assertionsPassed=true;
}catch(e){console.log(await page.locator('body').innerText());await page.screenshot({path:'tmp/step1-review/failure.png'});throw e;}finally{tearingDown=true;await browser.close();}
