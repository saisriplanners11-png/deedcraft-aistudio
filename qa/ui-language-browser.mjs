import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { loadEnv } from 'vite';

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
  await page.getByRole('button',{name:'Documents',exact:false}).first().click();
  await page.locator('.workflow-navigation').waitFor();
  const steps=page.locator('.workflow-steps button');
  const account=page.locator('.app-top .dc-drafting-account > summary');
  const toggle=page.locator('.dc-drafting-account .ui-language-toggle');
  assert.equal(await page.locator('.workflow-navigation .ui-language-toggle,.dc-account-bar .ui-language-toggle').count(),0,'The language switch belongs in the Account menu');
  const setLanguage=async language=>{
    if((await toggle.getAttribute('data-language'))!==language) {
      await account.click();
      await toggle.click();
      await page.keyboard.press('Escape');
    }
    assert.equal(await page.locator('html').getAttribute('lang'),language);
  };
  const next=page.locator('.workflow-next');
  async function checkFooter(label) {
    await next.scrollIntoViewIfNeeded();
    assert.equal(await next.evaluate(el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth&&(hit===el||el.contains(hit));}),true,`${label}: footer covered`);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${label}: page overflow`);
  }
  await page.setViewportSize({width:1596,height:731});
  await steps.nth(0).click();
  const instrument=page.locator('.setup-field select').first();
  const englishOptions=await instrument.locator('option').evaluateAll(items=>items.map(item=>({value:item.value,label:item.textContent})));
  assert.equal(englishOptions.length,17);
  await setLanguage('te');
  const teluguOptions=await instrument.locator('option').evaluateAll(items=>items.map(item=>({value:item.value,label:item.textContent})));
  assert.deepEqual(teluguOptions.map(o=>o.value),englishOptions.map(o=>o.value),'Instrument bindings must not change');
  assert.ok(teluguOptions.every(o=>/[\u0C00-\u0C7F]/u.test(o.label)),'Every instrument caption should be Telugu');
  for (const option of (process.env.UI_LANGUAGE_QA_FAST ? teluguOptions.filter(option=>option.value==='sale') : teluguOptions)) {
    await instrument.selectOption(option.value);
    assert.equal(await instrument.inputValue(),option.value);
    const count=await steps.count();
    for(let i=0;i<count;i++) {
      if((await steps.nth(i).textContent()).includes('ఆస్తి ప్లాన్'))continue;
      await steps.nth(i).click();
      await page.locator('#workspace-title').waitFor();
      assert.ok(/[\u0C00-\u0C7F]/u.test(await page.locator('#workspace-title').textContent()),`${option.value} step ${i} title untranslated`);
    }
    await steps.nth(0).click();
    console.log('Checked Telugu workflow',option.value,count);
  }
  await instrument.selectOption('sale');
  await steps.nth(4).click();
  await setLanguage('en');
  const margin=page.locator('[data-deed-field=stampPaperMargin] select');
  await margin.selectOption('100');
  const consideration=page.locator('[data-deed-field=consid] input');
  await consideration.fill('1234567');
  const values=await page.locator('.stage input,.stage select').evaluateAll(items=>items.map(el=>({id:el.name||el.id,value:el.value})));
  await setLanguage('te');
  assert.equal(await page.locator('#workspace-title').textContent(),'మార్కెట్ విలువ');
  assert.deepEqual(await page.locator('.stage input,.stage select').evaluateAll(items=>items.map(el=>({id:el.name||el.id,value:el.value}))),values,'Switching language must retain values');
  assert.equal(await margin.inputValue(),'100');
  await checkFooter('Telugu expanded');
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'ui-language-telugu-expanded.png'});
  await page.locator('.workflow-rail-toggle').click();
  await checkFooter('Telugu collapsed');
  await page.screenshot({path:'ui-language-telugu-collapsed.png'});
  const englishRemnants=await page.locator('.stage').evaluate(el=>{const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);const result=[];let node;while(node=walker.nextNode()){const text=node.textContent.trim();if(text.length>3&&/[A-Za-z]{3}/.test(text)&&!/[\u0C00-\u0C7F]/u.test(text)&&node.parentElement.getBoundingClientRect().width>0&&!node.parentElement.closest('input,textarea,option,[translate=no]'))result.push(text);}return result;});
  console.log('Market English remnants',englishRemnants);
  assert.deepEqual(englishRemnants,[],'Market labels and guidance should use only Telugu');
  await setLanguage('en');
  assert.equal(await page.locator('#workspace-title').textContent(),'Market Value');
  assert.equal(await consideration.inputValue(),'12,34,567');
  await account.click();
  await toggle.focus();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('html').getAttribute('lang'),'te','The switch supports the keyboard');
  assert.notEqual(await toggle.locator('.ui-language-thumb').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.app-top').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 241, 226)');
  assert.equal(await next.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
  await page.setViewportSize({width:390,height:844});
  await checkFooter('Telugu mobile');
  await page.locator('.theme-toggle').click();
  assert.equal(await page.locator('.app-top').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(50, 37, 30)');
  await checkFooter('Telugu mobile dark');
  await page.screenshot({path:'ui-language-telugu-mobile-dark.png'});
  await page.locator('.theme-toggle').click();
  await page.setViewportSize({width:1596,height:731});
  if ((await page.locator('.workflow-navigation').getAttribute('data-expanded')) !== 'true') await page.locator('.workflow-rail-toggle').click();
  await steps.last().click();
  const plan = page.frameLocator('iframe');
  await plan.locator('html[lang=te]').waitFor();
  await setLanguage('en');
  await plan.locator('html[lang=en]').waitFor();
  await setLanguage('te');
  await plan.locator('html[lang=te]').waitFor();
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('lang'),'te','Language preference should survive reload');
  await toggle.waitFor({state:'attached'});
  // Other same-origin app windows and the embedded plan inherit and track the preference.
  const other=await context.newPage();
  other.on('pageerror',error=>console.log('Other app error',error.message));
  other.on('console',message=>{if(message.type()==='error')console.log('Other app console',message.text());});
  await other.goto(origin+'/applications/index.html');
  await other.locator('.ui-language-toggle[data-language=te]').waitFor();
  await other.locator('.ui-language-toggle').click();
  await page.locator('.dc-drafting-account .ui-language-toggle[data-language=en]').waitFor({state:'attached'});
  await other.close();
  assert.deepEqual(errors,[]);
  assertionsPassed=true;
  console.log('PASS: all 17 Telugu deed choices, workflow titles, retained values, footer, preference persistence, cross-app language synchronization.');
} catch(error) {console.log('Page errors',errors);await page.screenshot({path:'ui-language-failure.png',fullPage:true});throw error;} finally {tearingDown=true;await browser.close();}
