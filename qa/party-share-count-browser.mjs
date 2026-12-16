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


const rt=await loadTemplateRuntime();let checks=0;
try{
 await page.goto(origin);const env=loadEnv('production',process.cwd(),'VITE_');const storageKey='sb-'+new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]+'-auth-token';await page.evaluate(({storageKey,user})=>localStorage.setItem(storageKey,JSON.stringify({access_token:'qa-local-session',refresh_token:'qa-local-refresh',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+86400,user})),{storageKey,user});
 for(const instrumentId of ['sale','gift','release','reconveyance','agreement_of_sale','power_of_attorney','partition'])for(const vendors of [1,2])for(const buyers of [1,2])for(const side of ['executant','claimant']){
  if(instrumentId==='partition'&&side==='claimant')continue;
  drafts.clear();const d=rt.newDraft();d.instrumentId=instrumentId;d.variantId=instrumentId==='sale'?'sale-with-undivided-share':undefined;d.step=side==='executant'?6:7;
  for(const role of ['executant','claimant'])for(let i=0;i<(role==='executant'?vendors:buyers);i++){const id=i?'party-'+i:'primary';d.manual[role+'|'+id+'|'+role+'Name']=role+' Person '+i;d.manual[role+'|'+id+'|'+role+'PartyType']='Individual';}
  d.manual['property|primary|category']='Vacant Plot';d.manual['property|primary|extentSqYards']='200';
  const saved={id:d.id,name:'Share matrix '+instrumentId,updatedAt:new Date().toISOString(),claimantNames:['QA'],deedType:instrumentId,draft:d,sourceFiles:{},planDrafts:{},referencePlanDrafts:{},selectedPlanSvgs:{},extraPartyRecords:{executant:[],claimant:[]},templateMode:'built-in',customTemplate:null};drafts.set(d.id,{id:d.id,kind:'deed',body:saved,revision:1});
  await page.reload();await page.getByRole('button',{name:'Continue / Edit'}).first().click();await page.getByRole('button',{name:/Add blank/}).first().waitFor();
  const count=instrumentId==='partition'?Math.max(2,vendors):side==='executant'?vendors:buyers;
  await page.waitForTimeout(100);
  assert.equal(await page.getByRole('textbox',{name:/undivided share percent/}).count(),count>1?count:0,instrumentId+' '+vendors+'/'+buyers+' '+side);checks++;
 }
 assert.deepEqual(errors,[]);assertionsPassed=true;console.log('PASS: '+checks+' browser share visibility combinations across seven deed families.');
}finally{tearingDown=true;await browser.close();}
