import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const origin = process.env.PARTITION_QA_ORIGIN || 'http://127.0.0.1:5178';
const browser = await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs:['--headless=old'],args:['--headless=new'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(20000);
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
  console.log('MOCK',url.pathname);
  if (url.pathname.endsWith('/user')) result = user;
  if (url.pathname.includes('is_account_admin')) result = false;
  if (url.pathname.includes('save_account_draft')) {
    const body = route.request().postDataJSON();
    drafts.set(body.draft_id, {
      id: body.draft_id,
      body: body.draft_body,
      revision: (body.expected_revision || 0) + 1,
    });
    result = (body.expected_revision || 0) + 1;
  } else if (url.pathname.includes('account_drafts')) result = [...drafts.values()];
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(result),
  });
});
try {
  console.log('Opening app'); await page.goto(origin); console.log('App opened');
  const storageKey = await page.evaluate(
    async () => (await import('/account.ts')).auth.auth.storageKey,
  );
  await page.evaluate(
    ({ storageKey, user }) =>
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          access_token: 'qa-local-session',
          refresh_token: 'qa-local-refresh',
          token_type: 'bearer',
          expires_at: Math.floor(Date.now() / 1000) + 86400,
          user,
        }),
      ),
    { storageKey, user },
  );
  console.log('Reloading'); await page.reload({waitUntil:'domcontentloaded',timeout:60000});console.log('Reloaded');
  await page.waitForTimeout(800);
  await page.evaluate(async () => {
    const { newDraft, draftReducer } = await import('/source-draft.ts');
    const { saveDeed } = await import('/saved-deeds.ts');
    const draft = draftReducer(newDraft(), {
      type: 'instrument',
      instrumentId: 'sale',
      variantId: 'outright-absolute-sale-deed',
    });
    Object.assign(draft.manual, {'executant|primary|executantName':'Seller Test','claimant|primary|claimantName':'Buyer Test','property|primary|category':'Vacant Plot','property|primary|consid':'999'});
    draft.propertyIds = ['shared-target'];
    Object.assign(draft.manual, {'property|shared-target|category':'Open Place','link|shared-title|linkOption':'linkDoc','link|shared-title|linkDocType':'Sale Deed','link|shared-title|linkDocNo':'1234/2020','link|shared-title|linkDocDate':'2020-01-02','link|shared-title|linkSro':'Sample'});
    draft.linkPropertyRecords['shared-title'] = 'primary';
    await saveDeed({
      id: draft.id,
      name: 'Grouped Sale QA',
      updatedAt: new Date().toISOString(),
      claimantNames: [],
      deedType: 'Sale',
      draft,
      sourceFiles: {},
      planDrafts: {},
      referencePlanDrafts: {},
      selectedPlanSvgs: {},
      extraPartyRecords: { executant: [], claimant: [] },
      templateMode: 'built-in',
      customTemplate: null,
    });
  });
  await page.reload({waitUntil:'domcontentloaded',timeout:60000});
  console.log('Opening saved draft',await page.locator('body').innerText()); await page.getByRole('button', { name: 'Continue / Edit' }).first().click();

  await page.getByRole('radio',{name:'New Sale (test)',exact:true}).check();
  const workspace=page.getByRole('region',{name:'Experimental Sale schedules'});
  await workspace.waitFor();
  await workspace.getByLabel('Shared title document for Property 2',{exact:true}).selectOption('shared-title');
  assert.equal(await workspace.getByLabel('Shared title document for Property 2',{exact:true}).inputValue(),'shared-title');
  await workspace.getByLabel('Schedule for Property 1',{exact:true}).selectOption('new');
  const group=workspace.getByRole('group',{name:'Vendor(s) for Schedule A',exact:true});
  await group.getByLabel(/^seller test$/i).check();
  await workspace.getByRole('group',{name:'Vendee(s) for Schedule A, Part 1',exact:true}).getByLabel(/^buyer test$/i).check();
  await workspace.getByLabel('Part sale value (₹)',{exact:true}).fill('123456.78');
  await workspace.getByRole('button',{name:'Add vendor schedule',exact:true}).click();
  const second=await workspace.getByLabel('Schedule for Property 1',{exact:true}).locator('option').nth(2).getAttribute('value');
  await workspace.getByLabel('Schedule for Property 1',{exact:true}).selectOption(second);
  assert.equal(await workspace.getByLabel('Part sale value (₹)',{exact:true}).inputValue(),'123456.78');
  assert(await workspace.getByRole('group',{name:'Vendee(s) for Schedule B, Part 1',exact:true}).getByLabel(/^buyer test$/i).isChecked());
  await workspace.getByRole('group',{name:'Vendor(s) for Schedule B',exact:true}).getByLabel(/^seller test$/i).check();
  assert.match(await workspace.innerText(),/1,23,456.78/);
  await page.getByRole('radio',{name:'Sale v16',exact:true}).check();assert.equal(await workspace.count(),0);
  const nav=page.getByRole('navigation',{name:'Deed steps',exact:true});
  const stepButtons=nav.getByRole('button',{name:/^\d+ /});const steps=await stepButtons.count();assert(steps>8);
  for(let i=0;i<steps;i++){
    await stepButtons.nth(i).click();
    const heading=await page.locator('h1').innerText();
    await page.getByRole('radio',{name:'New Sale (test)',exact:true}).check();assert.equal(await page.locator('h1').innerText(),heading);
    assert.equal(await workspace.getByLabel('Part sale value (₹)',{exact:true}).inputValue(),'123456.78');
    assert.equal(await workspace.getByLabel('Shared title document for Property 2',{exact:true}).inputValue(),'shared-title');
    await page.getByRole('radio',{name:'Sale v16',exact:true}).check();assert.equal(await page.locator('h1').innerText(),heading);
  }
  await page.getByRole('radio',{name:'New Sale (test)',exact:true}).check();
  await page.screenshot({path:'tmp/sale-grouped/desktop.png',fullPage:true});
  await page.waitForFunction(()=>document.body.innerText.includes('Saved'));
  await page.reload({waitUntil:'domcontentloaded',timeout:60000});await page.getByRole('button',{name:'Continue / Edit'}).first().click();
  assert(await page.getByRole('radio',{name:'New Sale (test)',exact:true}).isChecked());
  assert.equal(await page.getByRole('region',{name:'Experimental Sale schedules'}).getByLabel('Part sale value (₹)',{exact:true}).inputValue(),'123456.78');
  assert.equal(await page.getByLabel('Shared title document for Property 2',{exact:true}).inputValue(),'shared-title');
  await page.screenshot({path:'tmp/sale-grouped/assignment-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert(await page.getByRole('radio',{name:'Sale v16',exact:true}).isVisible());
  await page.screenshot({path:'tmp/sale-grouped/mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);assertionsPassed=true;console.log('PASS header switching at '+steps+' Sale steps; grouped values retained; desktop/mobile');
}catch(error){await page.screenshot({path:'tmp/sale-grouped/browser-failure.png',fullPage:true});console.log(await page.locator('body').innerText());throw error;}finally{tearingDown=true;await browser.close();}
