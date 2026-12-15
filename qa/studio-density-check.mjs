import { chromium } from 'playwright';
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
  const storageKey = await page.evaluate(async () => (await import('/account.ts')).auth.auth.storageKey);
  await page.evaluate(({storageKey,user}) => localStorage.setItem(storageKey,JSON.stringify({access_token:'qa-local-session',refresh_token:'qa-local-refresh',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+86400,user})),{storageKey,user});
  await page.reload();
  await page.getByRole('button',{name:'Documents',exact:false}).first().click();
  await page.getByRole('navigation',{name:'Deed steps',exact:true}).waitFor();
  console.log('Opened workspace');
  await page.getByRole('navigation',{name:'Deed steps',exact:true}).getByRole('button',{name:/1 Deed setup/}).click();
  async function checkFooter(label) {
    const next = page.locator('.workflow-next');
    await next.scrollIntoViewIfNeeded();
    const geometry = await next.evaluate(el => {
      const r=el.getBoundingClientRect();
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return { visible:r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth,
        reachable:!!hit && (hit===el || el.contains(hit)), rect:{x:r.x,y:r.y,width:r.width,height:r.height},viewport:{width:innerWidth,height:innerHeight} };
    });
    assert.equal(geometry.visible,true,`${label}: Next button outside viewport ${JSON.stringify(geometry)}`);
    assert.equal(geometry.reachable,true,`${label}: Next button covered`);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${label}: horizontal overflow`);
  }
  await page.setViewportSize({width:1596,height:731});
  await page.getByRole('navigation',{name:'Deed steps',exact:true}).getByRole('button',{name:/5 Market Value/}).click();
  await page.evaluate(()=>document.fonts.ready);
  for (const expanded of [true,false]) {
    if ((await page.locator('.workflow-navigation').getAttribute('data-expanded'))!==String(expanded)) await page.getByRole('button',{name:expanded?'Expand deed steps':'Collapse deed steps',exact:true}).click();
    await page.locator('.stage').evaluate(el=>el.scrollTop=0);
    await checkFooter(`Market Value rail=${expanded}`);
    await page.locator('.stage').evaluate(el=>el.scrollTop=0);
    const metrics=await page.locator('.stage').evaluate(el=>{
      const stage=el.getBoundingClientRect();
      const controls=[...el.querySelectorAll('input:not([type=checkbox]),select,textarea')];
      const bottom=stage.bottom;
      return {stage:{x:stage.x,y:stage.y,width:stage.width,height:stage.height},firstFieldTop:controls[0]?.getBoundingClientRect().top,fullyVisibleFields:controls.filter(c=>{const r=c.getBoundingClientRect();return r.width>0&&r.top>=stage.top&&r.bottom<=bottom}).length};
    });
    console.log('Density',expanded,metrics);
    assert.ok(metrics.firstFieldTop<300,'First field should be near the heading');
    assert.ok(metrics.fullyVisibleFields>=6,'More than the stamp controls should fit');
    await page.screenshot({path:`studio-market-${expanded?'expanded':'collapsed'}.png`});
  }
  assert.deepEqual(errors,[]);
  assertionsPassed=true;
} catch(error) { console.log('Page errors',errors); await page.screenshot({path:'studio-density-failure.png'}); throw error; } finally { tearingDown=true; await browser.close(); }
