import { chromium } from 'playwright';
import { loadEnv } from 'vite';
import assert from 'node:assert/strict';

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
  await page.goto(origin);
  const env=loadEnv('production',process.cwd(),'VITE_'); const storageKey=`sb-${new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
  await page.evaluate(({storageKey,user}) => localStorage.setItem(storageKey,JSON.stringify({access_token:'qa-local-session',refresh_token:'qa-local-refresh',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+86400,user})),{storageKey,user});
  await page.reload();
  await page.getByRole('button',{name:'Documents',exact:false}).first().click();
  await page.getByRole('navigation',{name:'Deed steps',exact:true}).waitFor();
  const steps=page.locator('.workflow-steps button');
  const failures=[]; let checks=0;
  async function audit(label) {
    await page.evaluate(()=>document.fonts.ready);
    const issues=await page.locator('.stage').evaluate(stage=>{
      const issues=[];
      if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page overflow');
      if(stage.scrollWidth>stage.clientWidth+1)issues.push(`stage overflow ${stage.scrollWidth}/${stage.clientWidth}`);
      for(const el of stage.querySelectorAll('.deed-field-grid,input:not([type=hidden]),select,textarea')) {
        const r=el.getBoundingClientRect(); if(!r.width||!r.height)continue;
        if(el.matches('input:not([type=checkbox]):not([type=radio]),select,textarea')&&!el.closest('.structure-table-scroll')&&r.width<30)issues.push(`squeezed ${el.getAttribute('aria-label')||el.closest('label')?.textContent}`);
        if(el.matches('.deed-field-grid')&&el.scrollWidth>el.clientWidth+1)issues.push(`grid overflow ${el.scrollWidth}/${el.clientWidth}`);
      }
      return issues;
    });
    if(issues.length) { failures.push({label,issues}); console.log('ISSUE',label,issues); }
    checks++;
  }
  for(const width of (process.env.FORM_QA_OPTIONS_ONLY ? [1440,390] : [1440,900,390])) {
    await page.setViewportSize({width,height:900});
    await steps.nth(0).click();
    const instrument=page.locator('.setup-field select').first();
    const instruments=await instrument.locator('option').evaluateAll(es=>es.map(e=>e.value));
    for(const id of instruments) {
      await steps.nth(0).click(); await instrument.selectOption(id);
      const variant=page.locator('.setup-field select').nth(1);
      if(await variant.count()) {
        for(const v of await variant.locator('option').evaluateAll(es=>es.map(e=>e.value))) { await steps.nth(0).click(); await variant.selectOption(v); await audit(`${width} ${id} variant ${v}`); if(process.env.FORM_QA_OPTIONS_ONLY) { for(let s=0;s<await steps.count();s++){await steps.nth(s).click();await audit(`${width} ${id} ${v} step ${s}`);} } }
      }
      for(let i=0;!process.env.FORM_QA_OPTIONS_ONLY && i<await steps.count();i++) {
        await steps.nth(i).click();
        await audit(`${width} ${id} step ${i}`);
      }
      console.log('Checked',width,id);
    }
    await steps.nth(0).click(); await instrument.selectOption('sale');
    const openType=page.locator('.property-type-control').getByRole('button',{name:'Change type'}); if(await openType.count())await openType.click(); const category=page.locator('.property-type-control select').first();
    for(const value of await category.locator('option').evaluateAll(es=>es.map(e=>e.value).filter(Boolean))) {
      await steps.nth(0).click(); const changeType=page.locator('.property-type-control').getByRole('button',{name:'Change type'}); if(await changeType.count())await changeType.click(); await category.selectOption(value);
      await audit(`${width} property ${value}`);
      const stage=page.locator('.property-type-control select').nth(1);
      const stages=await stage.count()?await stage.locator('option').evaluateAll(es=>es.map(e=>e.value).filter(Boolean)):[''];
      for(const state of stages) {
        await steps.nth(0).click(); if(state)await stage.selectOption(state);
        for(const i of [1,3,4]) {await steps.nth(i).click();await audit(`${width} ${value} ${state} step ${i}`);}
      }
    }
    for(const i of [5,6]) {
      await steps.nth(i).click(); const type=page.locator('.party-type-selector select').first();
      for(const value of await type.locator('option').evaluateAll(es=>es.map(e=>e.value).filter(Boolean))) {
        await type.selectOption(value);await audit(`${width} party ${i} ${value}`);
      }
    }
    await steps.nth(0).click(); await page.screenshot({path:`tmp/form-alignment-${width}.png`});
  }
  console.log(JSON.stringify({checks,failures,errors},null,2));
  assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);
  assertionsPassed=true;
} catch(error) { await page.screenshot({path:'tmp/form-alignment-failure.png'});throw error; } finally {tearingDown=true; await browser.close();}
