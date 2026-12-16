import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { loadEnv } from 'vite';
const browser = await chromium.launch({headless:true, channel:'chrome'});
try {
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const env = loadEnv('development', process.cwd(), 'VITE_');
 const authUrl = new URL(env.VITE_SUPABASE_URL);
 const user = { id: 'fe4672d8-35c8-43af-8513-d60748ff6661', email: 'guardian-qa@example.com', aud: 'authenticated', user_metadata: {}, app_metadata: {} };
 let saved;
 let revision = 1;
 await page.route(url => url.origin === authUrl.origin, async route => {
  const pathname = new URL(route.request().url()).pathname;
  if (pathname.includes('save_account_draft')) {
   saved = route.request().postDataJSON().draft_body;
   await route.fulfill({ json: ++revision });
   return;
  }
  const data = pathname.endsWith('/user') ? user : pathname.includes('is_account_admin') ? false
    : pathname.endsWith('/account_drafts') && saved ? [{ id: saved.id, body: saved, revision }] : [];
  await route.fulfill({ json: data, headers: { 'content-range': saved ? '0-0/1' : '*/0' } });
 });
 await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5191');
 await page.evaluate(({ key, user }) => localStorage.setItem(key, JSON.stringify({
  access_token: 'qa-local-session', refresh_token: 'qa-local-refresh', token_type: 'bearer', expires_at: Math.floor(Date.now() / 1000) + 86400, user,
 })), { key: 'sb-' + authUrl.hostname.split('.')[0] + '-auth-token', user });
 saved = await page.evaluate(async()=>{
  const {newDraft}=await import('/source-draft.ts');const draft=newDraft();draft.step=7;draft.revision=1;
  const people={primary:{claimantPartyType:'Minor',claimantName:'CHILD ONE',claimantDob:'2016-01-01'},m2:{claimantPartyType:'Minor',claimantName:'CHILD TWO',claimantDob:'2017-01-01'},g1:{claimantPartyType:'Guardian',claimantName:'ADULT ONE',claimantDob:'1980-01-01',claimantGuardianRelationship:'Mother',claimantAadhaar:'123456789012'},g2:{claimantPartyType:'Guardian',claimantName:'ADULT TWO',claimantDob:'1970-01-01',claimantGuardianRelationship:'Father',claimantAadhaar:'234567890123'}};
  for(const [id,values] of Object.entries(people))for(const[k,v]of Object.entries(values))draft.manual['claimant|'+id+'|'+k]=v;
  for (const [suffix, value] of Object.entries({
    PartyType: 'Minor', Name: 'MINOR SELLER', Dob: '2016-03-01', Gender: 'Male',
    GuardianName: 'ADULT SELLER GUARDIAN', GuardianDob: '1980-03-01', GuardianRelation: 'W/O', GuardianRelationship: 'Mother',
  })) draft.manual['executant|primary|executant' + suffix] = value;
  return {id:draft.id,updatedAt:new Date().toISOString(),claimantNames:['Guardian QA'],deedType:'Sale',draft,sourceFiles:{},planDrafts:{},referencePlanDrafts:{},selectedPlanSvgs:{},extraPartyRecords:{executant:[],claimant:['m2','g1','g2']},templateMode:'built-in',customTemplate:null};
 });
 await page.reload();await page.getByRole('button',{name:'Continue / Edit'}).click();
 const close=page.getByRole('button',{name:'Close',exact:true});if(await close.isVisible())await close.click();
 await page.locator('.workflow-steps button').filter({hasText:'Claimant'}).click();
 await page.getByRole('heading',{name:'Assigned guardians',exact:true}).first().waitFor();
 const minorCard = page.locator('.party-record-card[data-record-id="primary"]');
 assert(await minorCard.evaluate(card => {
   const identity = card.querySelector('input[value="CHILD ONE"]');
   const guardianHeading = [...card.querySelectorAll('h2,h3,h4')].find(heading => heading.textContent.trim() === 'Assigned guardians');
   return !!(identity.compareDocumentPosition(guardianHeading) & Node.DOCUMENT_POSITION_FOLLOWING);
 }));
 assert.equal(await page.getByLabel('Guardian full name',{exact:true}).count(),0);
 assert.equal(await page.getByLabel('Represented minor’s full name',{exact:true}).count(),0);
 const boxes=page.getByRole('checkbox',{name:'ADULT ONE',exact:true});assert.equal(await boxes.count(),2);
 await boxes.nth(0).check();await boxes.nth(1).check();
 const relationship = 'Guardian relationship to minor';
 const adultCard = page.locator('.party-record-card[data-record-id="g1"]');
 await minorCard.getByLabel(relationship, {exact:true}).fill('Maternal aunt');
 assert.equal(await adultCard.getByLabel(relationship, {exact:true}).inputValue(), 'Maternal aunt');
 const secondMinor = page.locator('.party-record-card[data-record-id="m2"]');
 assert.equal(await secondMinor.getByLabel(relationship, {exact:true}).inputValue(), 'Maternal aunt');
 await page.getByRole('checkbox',{name:'ADULT TWO',exact:true}).first().check();
 assert(await boxes.nth(0).isChecked());assert(await boxes.nth(1).isChecked());
 await page.locator('input[value="ADULT ONE"]').fill('ADULT UPDATED');
 assert.equal(await page.getByRole('checkbox',{name:'ADULT UPDATED',exact:true}).count(),2);
 assert(await page.getByRole('checkbox',{name:'ADULT UPDATED',exact:true}).first().isChecked());
 await minorCard.getByRole('button', {name:'Add guardian', exact:true}).click();
 assert(await minorCard.getByRole('checkbox', {name:'Unnamed guardian', exact:true}).isChecked());
 await page.locator('.workflow-steps button').filter({ hasText: 'Executant' }).click();
 const representation = page.locator('section.deed-section').filter({ has: page.getByRole('heading', { name: 'Minor / guardian representation', exact: true }) });
 const guardianGender = representation.getByLabel('Gender', { exact: true });
 const guardianRelation = representation.getByLabel('Relation', { exact: true });
 assert.equal(await guardianRelation.inputValue(), 'W/O');
 await guardianGender.selectOption('Female');
 await guardianRelation.selectOption('D/O');
 const savedUpdate = page.waitForResponse(response => {
   if (!response.url().includes('save_account_draft') || !response.ok()) return false;
   const manual = response.request().postDataJSON().draft_body.draft.manual;
   return manual['executant|primary|executantGuardianRelationship'] === 'Grandmother';
 });
 await representation.getByLabel(relationship, { exact: true }).fill('Grandmother');
 await savedUpdate;
 await page.reload();
 await page.getByRole('button', { name: 'Continue / Edit' }).click();
 await page.locator('.workflow-steps button').filter({ hasText: 'Executant' }).click();
 assert.equal(await guardianGender.inputValue(), 'Female');
 assert.equal(await guardianRelation.inputValue(), 'D/O');
 assert.equal(await representation.getByLabel(relationship, { exact: true }).inputValue(), 'Grandmother');
 assert.equal(await page.getByLabel('Gender', { exact: true }).first().inputValue(), 'Male');
 await page.setViewportSize({width:390,height:844});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
 console.log('PASS: minor first, separate claimant links, embedded guardian dropdowns, saved guardian round trip, and mobile width.');
}finally{await browser.close()}
