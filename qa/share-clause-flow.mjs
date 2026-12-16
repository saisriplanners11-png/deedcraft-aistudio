import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadTemplateRuntime } from '../template-runtime-loader.mjs';
const rt = await loadTemplateRuntime();
const bytes = new Uint8Array(await readFile(new URL('../sale-deed-template-v10.docx', import.meta.url)));
const validation = await rt.validateSaleDeedTemplate(bytes);
assert(validation.valid, validation.errors.join('\n'));
const source = { kind: 'custom', name: 'Sale v10', bytes, hash: '', validation };
async function render(state, selectedSource = source) {
  state.deedType = state.deedType === 'Gift' ? 'Gift' : 'Sale';
  const schedules = rt.scheduleMergesFor(state);
  const result = await rt.fillSaleDeed(rt.mergeValues(state), schedules[0].variant, rt.rewritesFor(state), schedules, selectedSource);
  assert.deepEqual(result.unmapped, []);
  return rt.docxToText(new Uint8Array(await result.blob.arrayBuffer()));
}
for (const mode of ['ordinary', 'gpa', 'agpa', 'undivided']) for (const vendors of [1, 2]) for (const vendees of [1, 2]) {
  const state = rt.sampleState((mode === 'undivided' ? 'ordinary' : mode) + '-plot');
  state.saleDocument = mode;
  if (vendors > 1) state.additionalExecutants = [{ id: 'vendor-2', values: { ...state.form, executantName: 'SECOND VENDOR' }, docNames: [] }];
  if (vendees > 1) state.additionalClaimants = [{ id: 'vendee-2', values: { ...state.form, claimantName: 'SECOND VENDEE' }, docNames: [] }];
  // Explicit percentages appear even for a single party.
  state.vendorSharesBySchedule = { primary: { primary: '50', 'vendor-2': '50' } };
  state.vendeeSharesBySchedule = { primary: { primary: '50', 'vendee-2': '50' } };
  if (['gpa','agpa'].includes(mode) && vendors > 1) state.saleAuthority.attorneys[0].principalIds.push('vendor-2');
  const text = await render(state);
  const [vendorBlock, remaining] = text.split('IN FAVOUR OF');
  assert(remaining, 'Missing party boundary');
  const vendeeBlock = remaining.split('FLOW OF TITLE')[0];
  const share = /holding\s+(?:an\s+)?undivided share of/i;
  const operativeStart = text.indexOf('NOW THIS SALE DEED WITNESSETH AS FOLLOWS:');
  const scheduleStart = text.indexOf('SCHEDULE OF PROPERTY', operativeStart);
  const operative = text.slice(operativeStart, scheduleStart);
  if (mode === 'undivided' && (vendors>1 || vendees>1)) assert.match(operative, /following undivided shares:/i);
  else assert.doesNotMatch(text, /following undivided shares:|50%/i);
  assert.doesNotMatch(text.slice(scheduleStart), /following undivided shares:/i);
  assert.doesNotMatch(text.slice(0, operativeStart), /holding.*undivided share|following undivided shares:/i);
  assert.equal(share.test(vendorBlock), false, `${mode}: ${vendors} vendor(s), ${vendees} vendee(s) — vendor clause`);
  assert.equal(share.test(vendeeBlock), false, `${mode}: ${vendors} vendor(s), ${vendees} vendee(s) — vendee clause`);
  if (vendors > 1) assert.doesNotMatch(vendorBlock, /50%/);
  if (vendees > 1) assert.doesNotMatch(vendeeBlock, /50%/);
  if (mode === 'undivided' && vendors === 1 && vendees === 1) assert.doesNotMatch(text, /50%/);
}
const singleFlat = await render(rt.sampleState('ordinary-flat-finished'));
assert.match(singleFlat, /undivided share of land/i, 'Flat land-area UDS is independent of party ownership allocation');
const multiSchedule = await render({...rt.sampleState('multiple'),saleDocument:'undivided'});
assert.match(multiSchedule, /following undivided shares:[^\n]*50% \(100 Sq\. Yards\)/);
const entity = rt.sampleState('entity');
assert.doesNotMatch(await render(entity), /holding\s+(?:an\s+)?undivided share of/i);
console.log('PASS: Sale party shares appear only in operative clauses across 16 Sale mode/party combinations; multiple schedules, entities and flat land UDS remain supported.');

for (const wording of ['50%', 'short', 'unsupported']) {
  const entries = await rt.readZip(bytes);
  const document = entries.find(entry => entry.name === 'word/document.xml');
  let xml = new TextDecoder().decode(document.data);
  xml = xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, paragraph => {
    paragraph = rt.replaceRunText(paragraph, /<(?:Executant|Claimant|Attorney) Share>/gi, () => wording === 'unsupported' ? 'half' : '50%');
    if (wording === 'short') paragraph = rt.replaceRunText(paragraph, /holding an undivided share of 50%/gi, () => 'holding 50% shares');
    return paragraph;
  });
  document.data = new TextEncoder().encode(xml);
  const replacement = { ...source, bytes: await rt.writeZip(entries) };
  for (const mode of ['undivided']) {
    const state = rt.sampleState('ordinary-plot');state.saleDocument='undivided';
    state.vendorSharesBySchedule = { primary: { primary: '50' } };
    state.vendeeSharesBySchedule = { primary: { primary: '50' } };
    if (wording === 'unsupported') {
      await assert.rejects(() => render(state, replacement), /share clause.*not supported/);
      continue;
    }
    assert.doesNotMatch(await render(state, replacement), /50%/);
    state.additionalExecutants = [{ id: 'vendor-2', values: { ...state.form, executantName: 'SECOND VENDOR' }, docNames: [] }];
    state.additionalClaimants = [{ id: 'vendee-2', values: { ...state.form, claimantName: 'SECOND VENDEE' }, docNames: [] }];
    state.vendorSharesBySchedule = { primary: { primary: '40', 'vendor-2': '60' } };
    state.vendeeSharesBySchedule = { primary: { primary: '40', 'vendee-2': '60' } };
    if (['gpa','agpa'].includes(mode)) state.saleAuthority.attorneys[0].principalIds.push('vendor-2');
    const output = await render(state, replacement);
    assert.match(output, /40%/); assert.match(output, /60%/);
    assert.doesNotMatch(output, /50%/);
    assert.equal(state.vendorSharesBySchedule.primary.primary, '40');
  }
}
console.log('PASS: replacement templates with fixed 50%, alternate wording, 40/60 allocations, stale saved shares and unsupported-clause rejection.');

for (const mode of ['ordinary', 'gpa', 'agpa']) {
  const state = rt.sampleState(mode + '-plot');
  state.additionalExecutants = [{ id: 'vendor-2', values: { ...state.form, executantName: 'SECOND VENDOR' }, docNames: [] }];
  state.additionalClaimants = [{ id: 'vendee-2', values: { ...state.form, claimantName: 'SECOND VENDEE' }, docNames: [] }];
  if (mode !== 'ordinary') state.saleAuthority.attorneys[0].principalIds.push('vendor-2');
  assert.doesNotMatch(await render(state), /holding.*undivided share|following undivided shares|____%/i);
  state.vendeeSharesBySchedule = { primary: { primary: '40', 'vendee-2': '60' } };
  const text = await render(state);
  assert.doesNotMatch(text.split('IN FAVOUR OF')[0], /holding.*undivided share/i);
  assert.doesNotMatch(text, /40%|60%/);
}
console.log('PASS: blank percentages omit all share clauses for multiple ordinary/GPA/AGPA parties; vendor and vendee entry are independent.');

for (const mode of ['gpa', 'agpa']) {
  const state = rt.sampleState(mode + '-plot');
  state.saleAuthority.attorneys[0].values.SharePercentage = '37.25';
  const text = await render(state);
  assert.doesNotMatch(text, /37\.25%/i);
  state.saleAuthority.attorneys[0].values.SharePercentage = '';
  assert.doesNotMatch(await render(state), /37\.25%|holding.*undivided share/i);
}
console.log('PASS: inactive attorney percentages are omitted in GPA and AGPA without clearing saved values.');

for (const category of ['ordinary-plot', 'ordinary-house-finished', 'ordinary-flat-finished']) {
  const state = rt.sampleState(category); state.deedType = 'Gift'; state.form.giftRelationship = 'daughter';
  state.vendorSharesBySchedule = { primary: { primary: '100' } };
  state.vendeeSharesBySchedule = { primary: { primary: '100' } };
  const output = await rt.fillGiftDeed(rt.mergeValues(state), rt.rewritesFor(state), rt.scheduleMergesFor(state));
  const text = await rt.docxToText(new Uint8Array(await output.blob.arrayBuffer()));
  assert.doesNotMatch(text, /holding.*undivided share|following undivided shares|100%/i);
  assert.equal(state.vendorSharesBySchedule.primary.primary, '100');
  if (category.includes('flat')) assert.match(text, /undivided share of land/i);
  delete state.vendorSharesBySchedule; delete state.vendeeSharesBySchedule;
  const blank = await rt.fillGiftDeed(rt.mergeValues(state), rt.rewritesFor(state), rt.scheduleMergesFor(state));
  assert.doesNotMatch(await rt.docxToText(new Uint8Array(await blank.blob.arrayBuffer())), /holding.*undivided share|100%/i);
}
console.log('PASS: Gift party/schedule percentages are omitted for plot, house and flat while saved allocations and flat land UDS survive.');

for (const mode of ['undivided', 'gift']) {
  const state = rt.sampleState((['gift','undivided'].includes(mode) ? 'ordinary' : mode) + '-plot');
  if (mode === 'undivided') state.saleDocument='undivided';
  if (mode === 'gift') { state.deedType = 'Gift'; state.form.giftRelationship = 'daughter'; }
  state.form.executantName = 'FIRST OWNER'; state.form.claimantName = 'FIRST RECIPIENT';
  state.additionalExecutants = [
    { id: 'owner-2', values: { ...state.form, executantName: 'BLANK OWNER' }, docNames: [] },
    { id: 'owner-3', values: { ...state.form, executantName: 'THIRD OWNER' }, docNames: [] },
  ];
  state.additionalClaimants = [
    { id: 'recipient-2', values: { ...state.form, claimantName: 'BLANK RECIPIENT' }, docNames: [] },
    { id: 'recipient-3', values: { ...state.form, claimantName: 'THIRD RECIPIENT' }, docNames: [] },
  ];
  state.vendorSharesBySchedule = { primary: { primary: '50', 'owner-2': '', 'owner-3': '30' } };
  state.vendeeSharesBySchedule = { primary: { primary: '25', 'recipient-2': ' ', 'recipient-3': '15' } };
  if (mode === 'gpa' || mode === 'agpa') state.saleAuthority.attorneys[0].principalIds.push('owner-2', 'owner-3');
  const schedules = rt.scheduleMergesFor(state);
  assert.deepEqual(schedules[0].vendorShares.map(s => [s.partyNumber, s.percentage]), [[1, '50'], [3, '30']]);
  assert.deepEqual(schedules[0].vendeeShares.map(s => [s.partyNumber, s.percentage]), [[1, '25'], [3, '15']]);
  const output = mode === 'gift'
    ? await rt.fillGiftDeed(rt.mergeValues(state), rt.rewritesFor(state), schedules)
    : await rt.fillSaleDeed(rt.mergeValues(state), schedules[0].variant, rt.rewritesFor(state), schedules, source);
  const text = await rt.docxToText(new Uint8Array(await output.blob.arrayBuffer()));
  for (const name of ['BLANK OWNER', 'BLANK RECIPIENT']) {
    assert(text.toUpperCase().includes(name), `${mode}: blank-share party must remain in the deed`);
    assert.doesNotMatch(text, new RegExp(name + '[^\\n]*undivided share', 'i'));
    assert.doesNotMatch(text, new RegExp('\\(2\\) ' + name + ' —', 'i'));
  }
  assert.doesNotMatch(text, /____%/);
  if (mode === 'gift') assert.doesNotMatch(text, /holding.*undivided share|following undivided shares|50%|30%|25%|15%/i);
  else { assert.match(text, /50%/); assert.match(text, /30%/); assert.match(text, /25%/); assert.match(text, /15%/); }
}
console.log('PASS: independent partial percentages for three executants and claimants in the explicit Sale share option and Gift omission; blank parties remain without share wording or placeholders.');
