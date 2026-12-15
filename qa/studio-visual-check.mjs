import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const origin = process.env.STUDIO_QA_ORIGIN || 'http://127.0.0.1:5173';
const browser = await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs: ['--headless=old'], args: ['--headless=new'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.routeWebSocket(url => url.host === new URL(origin).host, () => {});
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
  for (const size of [{width:1440,height:900},{width:1366,height:768},{width:1024,height:768},{width:768,height:1024},{width:390,height:844},{width:390,height:600},{width:320,height:568},{width:683,height:384},{width:844,height:390}]) {
    await page.setViewportSize(size);
    for (const expanded of [false,true,false]) {
      const rail=page.locator('.workflow-navigation');
      if ((await rail.getAttribute('data-expanded'))!==String(expanded)) await page.getByRole('button',{name:expanded?'Expand deed steps':'Collapse deed steps',exact:true}).click();
      await checkFooter(`${size.width}x${size.height} rail=${expanded}`);
      if (size.width===1366 && !expanded) await page.screenshot({path:'studio-collapsed.png'});
      await page.locator('.stage').evaluate(el=>el.scrollTop=el.scrollHeight);
      await checkFooter(`${size.width}x${size.height} scrolled rail=${expanded}`);
    }
    console.log('Continue button remains reachable',size);
  }
  await page.setViewportSize({width:1366,height:768});
  await page.locator('.workflow-next').click();
  await page.getByRole('heading',{name:'Link Deed & Enclosures',exact:true}).waitFor();
  await page.getByRole('button',{name:'Expand deed steps',exact:true}).click();
  await page.getByRole('navigation',{name:'Deed steps',exact:true}).getByRole('button',{name:/1 Deed setup/}).click();
  await page.evaluate(()=>document.fonts.ready); await page.screenshot({path:'studio-desktop.png',fullPage:true});
  console.log(await page.locator('.workflow-navigation').evaluate(el=>({background:getComputedStyle(el).backgroundColor,width:el.getBoundingClientRect().width})));
  console.log(await page.locator('.setup-field select').first().locator('option').allTextContents());
  const instrument = page.locator('.setup-field select').first();
  const ids = process.env.STUDIO_QA_FOOTER_ONLY ? [] : await instrument.locator('option').evaluateAll(items=>items.map(item=>item.value));
  for (const id of ids) {
    await instrument.selectOption(id);
    await page.getByRole('button',{name:'Collapse deed steps',exact:true}).click();
    await checkFooter(`${id} collapsed`);
    await page.getByRole('button',{name:'Expand deed steps',exact:true}).click();
    const nav = page.getByRole('navigation',{name:'Deed steps',exact:true});
    const buttons=nav.locator('.workflow-steps button');
    const labels=await buttons.allTextContents(); console.log('Starting',id,labels);
    for (let i=0;i<labels.length;i++) {
      if (labels[i].includes('Property Plan')) continue; console.log('Step',id,i); await buttons.nth(i).click();
      await page.locator('#workspace-title').waitFor();
      assert.equal(await page.locator('.stage').evaluate(el=>el.scrollWidth<=el.clientWidth+2),true,`${id}: ${labels[i]} overflow`);
    }
    await nav.getByRole('button',{name:/1 Deed setup/}).click();
    console.log('Checked',id,labels.length,'steps');
  }
  await page.getByRole('navigation',{name:'Deed steps',exact:true}).getByRole('button',{name:/Property Plan/}).click();
  await page.locator('iframe[title="Property Plan"]').waitFor();
  console.log('Property plan frame visible');
  await page.getByRole('navigation',{name:'Deed steps',exact:true}).getByRole('button',{name:/1 Deed setup/}).click();
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'studio-mobile.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Mobile page overflow');
  await page.getByRole('button',{name:'Collapse deed steps'}).click();
  await page.getByRole('button',{name:'Expand deed steps'}).click();
  assert.equal(await page.locator('.workflow-steps').isVisible(),true);
  await page.getByRole('button',{name:'Collapse deed steps',exact:true}).click();
  await page.getByRole('button',{name:'Switch to dark mode',exact:true}).click();
  await checkFooter('Dark mode mobile collapsed');
  assert.equal(await page.locator('.setup-field select').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16),true,'Readable field font');
  await page.screenshot({path:'studio-mobile-dark.png'});
  assert.deepEqual(errors,[]);
  assertionsPassed=true;
  console.log('Mobile navigation works. Errors:',errors);
} catch(error) { console.log('Page errors',errors); await page.screenshot({path:'studio-check-failure.png',fullPage:true}); throw error; } finally { tearingDown=true; await browser.close(); }





