import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const origin = process.env.PARTITION_QA_ORIGIN || 'http://127.0.0.1:5210';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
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
  await page.reload();
  await page.waitForTimeout(800);
  await page.evaluate(async () => {
    const { newDraft, draftReducer } = await import('/source-draft.ts');
    const { saveDeed } = await import('/saved-deeds.ts');
    const draft = draftReducer(newDraft(), {
      type: 'instrument',
      instrumentId: 'partition',
      variantId: 'co-owner-partition',
    });
    await saveDeed({
      id: draft.id,
      name: 'Partition QA',
      updatedAt: new Date().toISOString(),
      claimantNames: [],
      deedType: 'Partition',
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
  await page.reload();
  await page.getByRole('button', { name: 'Continue / Edit' }).first().click();
  const workspace = page.getByRole('region', { name: 'Partition allotments' });
  await workspace.waitFor();
  assert.equal(await workspace.getByRole('button', { name: /^Schedule / }).count(), 2);
  await page.getByLabel('Party 1 full name', { exact: true }).fill('Ravi Kumar');
  await page.getByLabel('Party 2 full name', { exact: true }).fill('Anitha Rao');
  await workspace.getByRole('button', { name: 'Add part', exact: true }).click();
  assert.equal(await workspace.getByRole('button', { name: /^Part \d/ }).count(), 2);
  await workspace.getByRole('button', { name: /^Schedule B/ }).click();
  assert.equal(await workspace.getByRole('button', { name: /^Part \d/ }).count(), 1);
  await workspace.getByRole('button', { name: 'Add party', exact: true }).click();
  assert.equal(await workspace.getByRole('button', { name: /^Schedule / }).count(), 3);
  const order = [
    'Deed setup',
    'Link Deed & Enclosures',
    'Jurisdiction',
    'Property Schedules',
    'Market Value',
    'Partitioner Details',
    'Document sets',
    'Reverify',
    'Generate Deed',
    'Property Plan',
  ];
  const navigate = async (index) => {
    console.log('Checking step', order[index]);
    if (page.viewportSize().width < 768)
      await page
        .getByLabel('Jump to section', { exact: true })
        .selectOption(String([0, 1, 2, 3, 4, 6, 5, 8, 9, 10][index]));
    else
      await page
        .getByRole('navigation', { name: 'Deed steps', exact: true })
        .getByRole('button', { name: new RegExp(`^${index + 1} ${order[index]}`) })
        .click();
    await page.getByRole('heading', { name: order[index], exact: true, level: 1 }).waitFor();
  };
  for (let i = 0; i < order.length; i++) await navigate(i);
  await navigate(4);
  await workspace.getByRole('button', { name: /^Schedule A/ }).click();
  await workspace.getByRole('button', { name: /^Part 1/ }).click();
  await page.locator('[data-deed-field="partitionDeclaredValue"] input').fill('2000000');
  await workspace.getByRole('button', { name: /^Part 2/ }).click();
  await page.locator('[data-deed-field="partitionDeclaredValue"] input').fill('1000000');
  await workspace.getByRole('button', { name: /^Schedule B/ }).click();
  await page.locator('[data-deed-field="partitionDeclaredValue"] input').fill('2000000');
  await workspace.getByRole('button', { name: /^Schedule C/ }).click();
  await page.locator('[data-deed-field="partitionDeclaredValue"] input').fill('1000000');
  assert.match(await workspace.innerText(), /Chargeable schedules “B” & “C” · ₹30,00,000/);
  await navigate(6);
  assert.equal(await workspace.getByLabel('Number of sets', { exact: true }).inputValue(), '4');
  assert.equal(await workspace.getByLabel('Number of sets for Party 1', { exact: true }).inputValue(), '2');
  assert.deepEqual(await workspace.getByLabel('Number of sets for Party 1', { exact: true }).locator('option').evaluateAll(options => options.map(option => option.value)), ['1', '2']);
  await workspace.getByLabel('Number of sets for Party 1', { exact: true }).selectOption('1');
  assert.equal(await workspace.getByLabel('Number of sets', { exact: true }).inputValue(), '3');
  assert.deepEqual(await workspace.locator('input[aria-label^="Set name for Party"]').evaluateAll(inputs => inputs.map(input => input.value)), ['ORIGINAL', 'DUPLICATE', 'TRIPLICATE']);
  await workspace.getByRole('button', { name: 'Use default for Party 1', exact: true }).click();
  assert.equal(await workspace.getByLabel('Number of sets', { exact: true }).inputValue(), '4');
  await page.waitForTimeout(1600);
  await page.reload();
  await page.getByRole('button', { name: 'Continue / Edit' }).first().click();
  await workspace.waitFor();
  await navigate(4);
  assert.match(await workspace.innerText(), /Chargeable schedules “B” & “C” · ₹30,00,000/);
  await navigate(6);
  assert.equal(await workspace.getByLabel('Set name for Party 1', { exact: true }).inputValue(), 'ORIGINAL');
  assert.match(await workspace.innerText(), /2 ORIGINAL sets retained by Party 1/);
  assert.equal(await workspace.getByLabel('Number of sets', { exact: true }).inputValue(), '4');
  await navigate(0);
  for (const scheduleLetter of ['A', 'B', 'C']) {
    await workspace
      .getByRole('button', { name: new RegExp(`^Schedule ${scheduleLetter}`) })
      .click();
    const count = await workspace.getByRole('button', { name: /^Part \d/ }).count();
    for (let part = 0; part < count; part++) {
      await workspace
        .getByRole('button', { name: /^Part \d/ })
        .nth(part)
        .click();
      if (!(await page.locator('.property-type-control select').count()))
        await page.getByRole('button', { name: 'Change type', exact: true }).click();
      await page.locator('.property-type-control select').selectOption('Vacant Plot');
    }
  }
  await navigate(8);
  const downloading = page.waitForEvent('download', { timeout: 120000 });
  await page.getByRole('button', { name: 'Download English (.docx)', exact: true }).click();
  await page.getByRole('button', { name: 'Download Anyway', exact: true }).click();
  const download = await downloading;
  const downloadPath =
    'C:/Users/saisr/.codex/visualizations/2026/12/08/01a255da-eb53-7933-93d8-9472a0ec0e3c/partition-browser-download.docx';
  await download.saveAs(downloadPath);
  const generatedText = await page.evaluate(async () => {
    const { listSavedDeeds } = await import('/saved-deeds.ts');
    const saved = (await listSavedDeeds())[0];
    return saved.generationManifest?.instrumentId;
  });
  assert.equal(generatedText, 'partition', 'The normal download must use the Partition renderer.');
  await navigate(0);
  await page.getByLabel('Party 3 full name', { exact: true }).fill('Kiran Rao');
  await page.getByLabel('Allotment for Party 2', { exact: true }).selectOption('cash');
  await page.getByLabel('Cash settlement amount (₹)', { exact: true }).fill('500000.50');
  await workspace.getByRole('checkbox', { name: 'RAVI KUMAR', exact: true }).check();
  await workspace.getByRole('checkbox', { name: 'KIRAN RAO', exact: true }).check();
  await page.getByLabel('Settlement status', { exact: true }).selectOption('paid');
  await page.getByLabel('Cash settlement payment method', { exact: true }).selectOption('RTGS');
  await page.getByLabel('Cash settlement date', { exact: true }).fill('2026-12-12');
  await page.getByLabel('Cash settlement reference', { exact: true }).fill('PARTITION-RTGS-123');
  assert.equal(await page.locator('.property-type-control').count(), 0);
  await navigate(1);
  assert.equal(await page.locator('.documents-step').count(), 0);
  await navigate(4);
  assert.match(await workspace.innerText(), /Chargeable schedules “B” & “C” · ₹15,00,000.50/);
  assert.equal(await page.locator('[data-deed-field="partitionDeclaredValue"] input').count(), 0);
  await page.waitForTimeout(1600);
  await page.reload();
  await page.getByRole('button', { name: 'Continue / Edit' }).first().click();
  await workspace.waitFor();
  await navigate(0);
  assert.equal(await page.getByLabel('Cash settlement reference', { exact: true }).inputValue(), 'PARTITION-RTGS-123');
  await page.getByLabel('Allotment for Party 2', { exact: true }).selectOption('property');
  assert.equal(await workspace.getByRole('button', { name: /^Part \d/ }).count(), 1);
  await page.getByLabel('Allotment for Party 2', { exact: true }).selectOption('cash');
  await navigate(8);
  const cashDownloading = page.waitForEvent('download', { timeout: 120000 });
  await page.getByRole('button', { name: 'Download English (.docx)', exact: true }).click();
  await page.getByRole('button', { name: 'Download Anyway', exact: true }).click();
  const cashDownload = await cashDownloading;
  const cashPath = downloadPath.replace('partition-browser-download', 'partition-cash-browser-download');
  await cashDownload.saveAs(cashPath);
  const cashText = await page.evaluate(async bytes => {
    const { docxToText } = await import('/docx.ts');
    return docxToText(new Uint8Array(bytes));
  }, [...await readFile(cashPath)]);
  assert.match(cashText, /ANITHA RAO acknowledges receipt of Rs\.5,00,000.50\/- from RAVI KUMAR & KIRAN RAO by RTGS/);
  assert.ok(cashText.includes('No immovable property is allotted to ANITHA RAO under this deed.'));
  assert.ok(cashText.includes('(4) sets i.e. 2 ORIGINAL sets, 1 DUPLICATE set & 1 TRIPLICATE set'));
  assert.ok(!cashText.includes('DUPLICATE sets will be retained by party no.1'));
  assert.ok(cashText.includes('the 2 ORIGINAL sets will be retained by party no.1'));
  assert.ok(!cashText.slice(cashText.indexOf('SCHEDULE “B”'), cashText.indexOf('SCHEDULE “C”')).includes('PART (1)'));
  await navigate(0);
  const setupCard = await page.locator('.partition-setup .setup-card').first().boundingBox();
  const partiesCard = await page.locator('.partition-setup .partition-workspace').boundingBox();
  assert.ok(setupCard && partiesCard && partiesCard.y >= setupCard.y + setupCard.height,
    'Partition setup must show deed selection before the parties card, matching the prototype.');
  await page.screenshot({
    path: 'C:/Users/saisr/.codex/visualizations/2026/12/08/01a255da-eb53-7933-93d8-9472a0ec0e3c/partition-flow-desktop.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  for (let i = 0; i < order.length; i++) {
    if (await page.getByRole('button', { name: 'Expand deed steps', exact: true }).isVisible())
      await page.getByRole('button', { name: 'Expand deed steps', exact: true }).click();
    await navigate(i);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      `Horizontal overflow on ${order[i]}`,
    );
  }
  await page.screenshot({
    path: 'C:/Users/saisr/.codex/visualizations/2026/12/08/01a255da-eb53-7933-93d8-9472a0ec0e3c/partition-flow-mobile.png',
    fullPage: true,
  });
  await page.waitForLoadState('networkidle');
  assert.deepEqual(errors, []);
  assertionsPassed = true;
  console.log(
    'All 10 steps, property/cash switching, payer details, cash totals, save/reopen, actual cash Word download and mobile flow passed.',
  );
} catch (error) {
  await page.screenshot({
    path: 'C:/Users/saisr/.codex/visualizations/2026/12/08/01a255da-eb53-7933-93d8-9472a0ec0e3c/partition-flow-failure.png',
    fullPage: true,
  });
  console.log((await page.locator('body').innerText()).slice(0, 1800));
  throw error;
} finally {
  tearingDown = true;
  await page.close();
  await context.close();
  await browser.close();
}
