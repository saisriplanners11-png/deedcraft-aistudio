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
try {
  await page.goto(origin);
  const env = loadEnv('production', process.cwd(), 'VITE_');
  const storageKey = `sb-${new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
  await page.evaluate(({storageKey,user}) => localStorage.setItem(storageKey,JSON.stringify({access_token:'qa-local-session',refresh_token:'qa-local-refresh',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+86400,user})),{storageKey,user});
  await page.reload();

  await page.evaluate(async () => {
    const {newDraft}=await import('/source-draft.ts'); const {saveDeed}=await import('/saved-deeds.ts');
    const d=newDraft();d.step=1;d.propertyIds=['second'];d.manual={'property|primary|category':'Residential','property|second|category':'Open Place'};
    for(const [id,status] of [['manual',null],['uploaded','done'],['failed','error'],['reading','reading']]){
      d.linkPropertyRecords[id]='primary';d.manual['link|'+id+'|linkOption']='linkDoc';
      if(id==='manual')d.manual['link|'+id+'|linkDocNo']='MANUAL-42';
      if(status)d.sources.push({id:'source-'+id,revision:0,name:id+'.pdf',hash:id,status,assignment:{role:'link',record:id,propertyRecord:'primary'},...(status==='error'?{error:'Test failure'}:{})});
    }
    await saveDeed({id:d.id,updatedAt:new Date().toISOString(),claimantNames:['STEP2 QA'],deedType:'Sale',draft:d,sourceFiles:{},planDrafts:{},referencePlanDrafts:{},selectedPlanSvgs:{},extraPartyRecords:{executant:[],claimant:[]},templateMode:'built-in',customTemplate:null});
  });
  await page.reload();
  await page.getByRole('button',{name:'Documents',exact:false}).first().click();
  console.log((await page.locator('body').innerText()).slice(-7000));
  await page.locator('.app-top .brand').evaluate(el=>el.click());
  console.log('LIBRARY',await page.locator('body').innerText());
  await page.locator('.saved-deed-card').filter({hasText:'STEP2 QA'}).getByRole('button',{name:'Continue / Edit'}).click();
  await page.locator('.documents-toolbar').waitFor();
  assert.equal(await page.locator('.link-record [aria-expanded="false"]').count(),4);
  const order = () => page.locator('.link-record').evaluateAll(nodes => nodes.map(node => node.dataset.recordId));
  const original = await order();
  const row = id => page.locator('.record-drop-target').filter({has:page.locator('[data-record-id="'+id+'"]')});
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  await row(original[0]).locator('.document-card-heading').dispatchEvent('dragstart',{dataTransfer});
  await row(original[2]).dispatchEvent('dragover',{dataTransfer});
  assert.ok((await row(original[2]).getAttribute('class')).includes('is-drag-over'));
  await row(original[2]).dispatchEvent('drop',{dataTransfer});
  await row(original[0]).locator('.document-card-heading').dispatchEvent('dragend',{dataTransfer});
  assert.deepEqual(await order(),[original[1],original[2],original[0],original[3]]);
  await page.getByRole('button',{name:'+ Add document',exact:true}).click();
  await page.getByRole('button',{name:'Link Deed',exact:true}).click();
  await page.getByRole('button',{name:'Continue with 1 document',exact:true}).click();
  assert.equal(await page.locator('.link-record').count(),5);
  assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'+ Add document');
  await page.getByRole('button',{name:'View document',exact:true}).click();
  assert.equal(await page.locator('.link-record [aria-expanded="true"]').count(),1);

  const manual=page.locator('[data-record-id="manual"]');
  await manual.getByRole('button',{name:'Expand',exact:false}).click();
  await manual.locator('[data-deed-field="linkDocNo"] input').fill('MANUAL-EDIT-43');
  await manual.getByRole('button',{name:'Collapse',exact:false}).click();
  assert.equal(await manual.locator('[data-deed-field="linkDocNo"] input').inputValue(),'MANUAL-EDIT-43');
  await page.screenshot({path:'step2-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('.documents-step').evaluate(el=>el.scrollIntoView({block:'start'}));
  await page.screenshot({path:'step2-mobile.png',fullPage:true});
  const expandedCard=page.locator('.link-record').last();
  await expandedCard.scrollIntoViewIfNeeded();
  const control=expandedCard.locator('[aria-expanded]');
  assert.ok(await control.evaluate(el=>el.getBoundingClientRect().width>=44));
  await page.screenshot({path:'step2-mobile-card.png'});
  await page.getByRole('button',{name:'Schedule 2 · Open Place',exact:true}).click();
  assert.equal(await page.locator('.link-record').count(),0);
  await page.getByRole('button',{name:'+ Add document',exact:true}).click();
  await page.getByRole('button',{name:'Link Deed',exact:true}).click();
  await page.getByRole('button',{name:'Continue with 1 document',exact:true}).click();
  assert.equal(await page.locator('.link-record').count(),1);
  await page.getByRole('button',{name:'Schedule 1 · Residential',exact:true}).click();
  assert.equal(await page.locator('.link-record').count(),5);
  for(const width of [1440,390]) {
    await page.setViewportSize({width,height:950});
    const steps=page.locator('.workflow-steps button');
    for(const index of [0,2,3,4,5,6,7,8,9]) {
      await steps.nth(index).evaluate(el=>el.click());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No overflow at step '+index+' width '+width);
      assert.equal(await page.locator('.field-help:visible,.screen-guide:visible').count(),0);
    }
  }
  console.log('Simplified workflow desktop/mobile and Step 2 checks passed');
} finally {await browser.close();}
