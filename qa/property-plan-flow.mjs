import { chromium } from 'playwright';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const base = 'http://127.0.0.1:5187';
const rows = new Map();
process.env.VITE_SUPABASE_URL = base;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'deedcraft-browser-fixture';
const dev = await createServer({
  server: { host: '127.0.0.1', port: 5187, strictPort: true, hmr: false },
  plugins: [{
    name: 'property-plan-test-account',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url, base);
        if (!url.pathname.startsWith('/rest/v1/')) return next();
        if (request.method === 'OPTIONS') { response.writeHead(204).end(); return; }
        let json = null;
        if (url.pathname.endsWith('/is_account_admin')) json = false;
        if (url.pathname.endsWith('/account_drafts')) {
          const kind = url.searchParams.get('kind')?.slice(3);
          json = [...rows.values()].filter(row => row.kind === kind);
        }
        if (request.method === 'POST' && url.pathname.endsWith('/save_account_draft')) {
          const chunks = [];
          for await (const chunk of request) chunks.push(chunk);
          if (!chunks.length) { response.writeHead(400).end(); return; }
          const { draft_id: id, draft_kind: kind, draft_body: body, expected_revision: expected } = JSON.parse(Buffer.concat(chunks));
          json = expected + 1;
          rows.set(kind + '|' + id, { kind, id, body, revision: json });
        }
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(json));
      });
    },
    transformIndexHtml: html => html.replace(/<link[^>]+https:\/\/fonts\.(googleapis|gstatic)\.com[^>]+>/g, ''),
  }],
});
await dev.listen();

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    || (process.platform === 'win32' ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : undefined),
});
const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1365, height: 900 } });
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const user = { id: '9fdf7f67-bf0f-4dc5-b7c5-c44b7b434d1b', email: 'plan-qa@example.test', aud: 'authenticated', role: 'authenticated' };
const token = ['e30', Buffer.from(JSON.stringify({ sub: user.id, role: user.role })).toString('base64url'), 'fixture'].join('.');
await page.addInitScript(({ token, user }) => {
  if (window !== top || localStorage.getItem('sb-127-auth-token')) return;
  localStorage.setItem('sb-127-auth-token', JSON.stringify({
    access_token: token, refresh_token: 'fixture', token_type: 'bearer',
    expires_at: Math.floor(Date.now() / 1000) + 3600, user,
  }));
}, { token, user });
async function until(check, timeout = 20000) {
  const deadline = Date.now() + timeout;
  let last;
  do {
    try { await check(); return; } catch (error) { last = error; }
    await delay(100);
  } while (Date.now() < deadline);
  throw last;
}
const expectValue = (locator, value) => until(async () => assert.equal(await locator.inputValue({ timeout: 500 }), value));

try {
  await page.goto(base + '/?workspace=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  const seeded = await page.evaluate(async () => {
    const { newDraft, draftReducer, appStateFor } = await import('/source-draft.ts');
    const { guidedPlanFromDraft } = await import('/guided-reference-integration.ts');
    const deed = (name, values, twoSchedules = false) => {
      let draft = newDraft();
      if (twoSchedules) draft = draftReducer(draft, { type: 'add-property', id: 'second' });
      for (const [key, value] of Object.entries(values)) draft = draftReducer(draft, { type: 'manual', key, value });
      draft = { ...draft, step: 10, activePropertyId: 'primary' };
      return {
        id: draft.id, name, deedType: 'Sale', claimantNames: [], updatedAt: new Date().toISOString(), draft,
        sourceFiles: {}, planDrafts: {}, referencePlanDrafts: {}, selectedPlanSvgs: {}, step13PlanSelectedSvgs: {},
        extraPartyRecords: { executant: [], claimant: [] }, templateMode: 'built-in', customTemplate: null,
      };
    };
    const first = deed('Property plan fixture A', {
      'property|primary|surveyNo': 'FIRST/123', 'property|primary|extentSqYards': '100',
      'property|primary|village': 'Test Village', 'property|primary|mandal': 'Test Mandal',
      'property|primary|dimensionNorth': '30 ft', 'property|primary|dimensionSouth': '30 ft',
      'property|primary|dimensionEast': '30 ft', 'property|primary|dimensionWest': '30 ft',
      'property|primary|boundaryNorth': 'North Road', 'property|primary|boundarySouth': 'South Road',
      'property|primary|boundaryEast': 'East Road', 'property|primary|boundaryWest': 'West Road',
      'property|second|surveyNo': 'SECOND/456', 'property|second|extentSqYards': '200',
      'executant|primary|executantName': 'Sample Seller', 'executant|primary|executantRelativeName': 'Seller Parent',
      'claimant|primary|claimantName': 'Sample Buyer', 'claimant|primary|claimantRelativeName': 'Buyer Parent',
    }, true);
    const plan = guidedPlanFromDraft(appStateFor(first.draft), 'primary');
    delete plan.deedParties;
    plan.boundaries.mapRotation = 180;
    first.step13PlanDrafts = { primary: plan };
    const attachment = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1"/></svg>';
    first.selectedPlanSvgs = { primary: attachment };
    first.step13PlanSelectedSvgs = { primary: attachment };
    const second = deed('Property plan fixture B', { 'property|primary|surveyNo': 'OTHER/789' });
    return [first, second];
  });
  for (const body of seeded) rows.set('deed|' + body.id, { kind: 'deed', id: body.id, body, revision: 1 });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  const open = async name => page.locator('.saved-deed-card, article').filter({ hasText: name }).getByRole('button', { name: 'Continue / Edit' }).first().click();
  const plan = page.frameLocator('iframe[title="Property Plan"]');
  const survey = plan.locator('#input-survey-no');
  let blockEditor = true;
  await page.route('**/step13-reference-plan/index.html?*', async route => {
    if (blockEditor) await route.fulfill({ contentType: 'text/html', body: '<p>Editor did not initialize</p>' });
    else await route.continue();
  });
  await open('Property plan fixture A');
  await page.getByText('Loading the property plan editor…').waitFor();
  const failedFrame = await page.locator('iframe[title="Property Plan"]').getAttribute('src');
  const retry = page.getByRole('button', { name: 'Retry plan editor' });
  await retry.waitFor({ timeout: 22000 });
  blockEditor = false;
  await retry.click();
  await expectValue(survey, 'FIRST/123');
  assert.notEqual(await page.locator('iframe[title="Property Plan"]').getAttribute('src'), failedFrame);
  await page.evaluate(url => {
    const former = new URL(url, location.origin);
    window.dispatchEvent(new MessageEvent('message', {
      source: document.querySelector('iframe[title="Property Plan"]').contentWindow, origin: location.origin, data: {
        type: 'deedcraft:guided-plan-error', revision: 1, error: 'Late message from failed editor',
        ...Object.fromEntries(former.searchParams),
      },
    }));
  }, failedFrame);
  assert.equal(await page.getByText('Late message from failed editor').count(), 0);
  await page.getByText('This generator plan is selected for this schedule.').waitFor();
  await page.getByRole('button', { name: 'Schedule 2', exact: true }).click();
  await expectValue(survey, 'SECOND/456');
  const previousFrame = await page.locator('iframe[title="Property Plan"]').getAttribute('src');
  await page.getByRole('button', { name: 'Schedule 1', exact: true }).click();
  await expectValue(survey, 'FIRST/123');
  await page.evaluate(url => {
    const former = new URL(url, location.origin);
    const source = document.querySelector('iframe[title="Property Plan"]').contentWindow;
    window.dispatchEvent(new MessageEvent('message', { source, origin: location.origin, data: {
      type: 'deedcraft:guided-plan-error', revision: 1, error: 'Late message from schedule 2',
      ...Object.fromEntries(former.searchParams),
    } }));
  }, previousFrame);
  assert.equal(await page.getByText('Late message from schedule 2').count(), 0);
  await page.getByRole('button', { name: /^4 Property Schedules/ }).click();
  await page.getByRole('textbox', { name: 'Survey no(s).' }).fill('FIRST/UPDATED');
  await until(() => assert.equal(rows.get('deed|' + seeded[0].id)?.body.selectedPlanSvgs.primary, undefined));
  await page.getByRole('button', { name: /11 Property Plan/ }).click();
  await expectValue(survey, 'FIRST/UPDATED');
  assert.equal(await page.getByRole('button', { name: /Review and refresh from deed/ }).count(), 0);
  await plan.getByRole('button', { name: /Next: Parties/ }).first().click();
  const seller = plan.locator('input[value="SAMPLE SELLER"]:visible').first();
  await seller.fill('PLAN SELLER');
  await plan.locator('input[value="PLAN SELLER"]').waitFor();
  await page.getByRole('button', { name: 'Use this plan in deed' }).click();
  await page.getByText('This generator plan is selected for this schedule.').waitFor({ timeout: 20000 });
  const download = page.waitForEvent('download', { timeout: 30000 });
  await page.getByRole('button', { name: 'Download plan PDF' }).click();
  assert.match((await download).suggestedFilename(), /\.pdf$/i);
  await page.getByRole('button', { name: 'Saved deeds' }).click();
  await open('Property plan fixture B');
  await expectValue(survey, 'OTHER/789');
  await page.getByRole('button', { name: 'Saved deeds' }).click();
  await open('Property plan fixture A');
  await expectValue(survey, 'FIRST/UPDATED');
  await plan.getByRole('button', { name: /Next: Parties/ }).first().click();
  await plan.locator('input[value="PLAN SELLER"]:visible').waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: draft and schedule isolation, old attachment retained until a deed edit, automatic sync, editor timeout and retry, stale-message guards, capture and plan-only PDF export.');
} catch (error) {
  console.error('Browser errors:', errors);
  console.error('Active frames:', page.frames().map(frame => frame.url()));
  console.error('Visible page:', (await page.locator('body').innerText()).slice(0, 1400));
  for (const frame of page.frames().slice(1)) console.error('Visible plan:', (await frame.locator('body').innerText()).slice(0, 500));
  throw error;
} finally {
  await browser.close();
  await dev.close();
}
