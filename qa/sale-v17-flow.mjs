import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadTemplateRuntime} from '../template-runtime-loader.mjs';

const rt = await loadTemplateRuntime();
const source = await readFile('structured-templates/sale-deed-v17.docx');
assert.equal(createHash('sha256').update(source).digest('hex'), 'bbd4b891059650cbe6dfa7a9653d3d2b2f9c5e28e22fcd4e2123dd212868ec16');
await mkdir('tmp/sale-v17', {recursive:true});
let count = 0;
async function render(id, state) {
  const before = JSON.stringify(state);
  const compiled = rt.compileDeed({state, instrumentId:'sale', variantId:rt.saleVariant(state.saleDocument), snapshotHash:id,
    values:rt.mergeValues(state), schedules:rt.scheduleMergesFor(state), rewrites:rt.rewritesFor(state), unresolvedWarnings:[]});
  const output = await rt.renderArtifact(compiled, 'docx');
  assert.equal(output.manifest.templateVersionId, 'sale-deed-v17');
  assert.deepEqual(output.result.unmapped, []);
  assert.equal(JSON.stringify(state), before);
  const bytes = new Uint8Array(await output.result.blob.arrayBuffer());
  const text = await rt.docxToText(bytes);
  assert.doesNotMatch(text, /<[^<>]+>|CURRENT TEMPLATE REVIEW|undefined|NaN|Registered Deed: Registered Deed:/);
  await writeFile('tmp/sale-v17/' + id + '.docx', bytes);
  count++;
  return text;
}
const record = (id, values) => ({id, values, docNames:[]});
if (!process.env.SALE_V17_DETAILS_ONLY) for (const mode of ['ordinary','gpa','agpa','undivided']) {
  for (const category of ['plot','open','house-finished','house-semi','flat-finished','flat-semi','dismantled','part']) {
    const state = {...rt.sampleState((mode === 'undivided' ? 'ordinary' : mode) + '-' + category), deedType:'Sale', saleDocument:mode};
    if (mode === 'undivided') {
      state.additionalExecutants = [record('second', {...state.form, executantName:'Second Vendor'})];
      state.vendorSharesBySchedule = {primary:{primary:'37.25'}};
      state.linkRecordsBySchedule = {primary:[record('history', {linkOption:'jointAcquisition', otherOriginalJointPurchasers:'Historical Owner',
        originalAcquisitionExtent:'800', historicalVendorShare:'one half', historicalVendorShareExtent:'400'})]};
    }
    const text = await render(mode + '-' + category, state);
    if (mode === 'undivided') { assert.match(text, /50% share/); assert.match(text, /37.25%/); assert.match(text, /Historical Owner/); }
    else assert.doesNotMatch(text, /Historical Owner/);
    if (['gpa','agpa'].includes(mode)) assert.match(text, /REPRESENTATIVE FOR AND ON BEHALF OF THE VENDOR/);
    else assert.doesNotMatch(text, /REPRESENTATIVE FOR AND ON BEHALF OF/);
  }
}
const state = {...rt.sampleState('ordinary-house-finished'), deedType:'Sale'};
state.linkRecordsBySchedule = {primary:[
  record('title', {linkOption:'linkDoc', linkDocType:'Sale Deed', linkDocNo:'SOURCE-TITLE', linkDocDate:'2010-01-01', linkSro:'Source SRO', recitalPartyName:'Historical Owner', recitalPartySelection:'Confirmed Acquirer', recitalPropertyType:'Vacant Plot', recitalPropertyExtent:'800 Sq.yards', recitalPropertyIdentifier:'Survey No. 88', recitalPropertyPlace:'Historical Town'}),
  record('nala', {linkOption:'nala', nalaOrderNo:'NALA-ONLY', recitalPartyName:'Conversion Owner', recitalPropertyExtent:'1000 Sq.yards'}),
  record('converted', {linkOption:'nala', nalaOrderNo:'NALA-CONVERTED', recitalPartyName:'Converted Source Owner', nalaExtent:'00-02'}),
  record('tax', {linkOption:'houseTax', houseTaxReceiptNo:'TAX-ONLY', localBodyName:'Source Council', recitalPartyName:'Tax Owner', bearingHNo:'SOURCE-TAX-HOUSE'}),
]};
const recitals = await render('independent-source-owners', state);
assert.match(recitals, /Registered Deed: The Confirmed Acquirer[^\n]*SOURCE-TITLE/);
assert.match(recitals, /Nala Order:.*Conversion Owner[^\n]*NALA-ONLY/);
assert.match(recitals, /Property Tax: The Tax Owner[^\n]*TAX-ONLY/);
assert.doesNotMatch(recitals, /Historical Owner/);
assert.match(recitals, /Registered Deed:.*800 Sq.yards[^\n]*Survey No. 88[^\n]*Historical Town/);
assert.match(recitals, /Nala Order:.*1000 Sq.yards/);
assert.match(recitals, /Nala Order:.*Converted Source Owner[^\n]*242 Sq.yards[^\n]*NALA-CONVERTED/);
assert.match(recitals, /Property Tax:.*SOURCE-TAX-HOUSE/);

const minorState = {...rt.sampleState('ordinary-plot'), deedType:'Sale'};
minorState.form = {...minorState.form, claimantPartyType:'Minor', claimantName:'Minor Child', claimantDob:'2016-08-04',
  claimantGuardianName:'Adult Guardian', claimantGuardianRelationship:'Father', claimantGuardianRelation:'S/O',
  claimantGuardianRelativeName:'Elder', claimantGuardianDob:'1970-01-01', claimantGuardianOccupation:'Teacher',
  claimantGuardianHNo:'GUARDIAN-HOUSE', claimantGuardianLocality:'Guardian Locality', claimantGuardianVillage:'Guardian Village',
  claimantGuardianMandal:'Guardian Mandal', claimantGuardianDistrict:'Guardian District', claimantGuardianState:'Telangana',
  claimantGuardianPinCode:'505303', claimantGuardianMobile:'9000000001', claimantGuardianAadhaar:'555566667777'};
const minorText = await render('minor-buyer', minorState);
assert.match(minorText, /PHOTOGRAPHS AND FINGERPRINTS AS PER SECTION 32A/);
assert.match(minorText, /Adult Guardian/i);
assert.match(minorText, /GUARDIAN-HOUSE/);
assert.match(minorText, /REPRESENTED BY HIS\/HER LAWFUL GUARDIAN/);

for (const sides of [['claimant'], ['executant','claimant']]) {
  const represented = {...rt.sampleState('ordinary-plot'), deedType:'Sale', partyPeopleByParty:{}};
  for (const side of sides) {
    Object.assign(represented.form, {[side+'PartyType']:'Company', [side+'EntityName']:'Test '+side+' Company', [side+'EntityAddress']:'Test Office'});
    represented.partyPeopleByParty[side+'|primary'] = {members:[], representatives:[{id:side+'-signer', name:'Test '+side+' Signer',
      relation:'S/O', relationName:'Test Parent', designation:'Director', dob:'1980-01-01', age:'46', mobile:'9876543210',
      aadhaar:'111122223333', pan:'ABCDE1234F', hNo:'1-1', locality:'Test Locality', village:'Test Village', mandal:'Test Mandal',
      district:'Test District', state:'Telangana', pinCode:'500001'}]};
  }
  const text = await render('representatives-'+sides.join('-'), represented);
  assert.match(text, /REPRESENTATIVE FOR AND ON BEHALF OF THE VENDEE/);
  if(sides.includes('executant')) assert.match(text, /REPRESENTATIVE FOR AND ON BEHALF OF THE VENDOR/);
  else assert.doesNotMatch(text, /REPRESENTATIVE FOR AND ON BEHALF OF THE VENDOR/);
}
const shared = structuredClone(minorState);
shared.form.claimantGuardianIds = 'guardian';
const guardian = {...minorState.form, claimantPartyType:'Guardian'};
for(const suffix of ['Name','Relation','RelativeName','Dob','Occupation','HNo','Locality','Village','Mandal','District','State','PinCode','Mobile','Aadhaar']) {
  guardian['claimant'+suffix] = minorState.form['claimantGuardian'+suffix] || '';
  delete guardian['claimantGuardian'+suffix];
}
shared.additionalClaimants = [record('second-minor',{...shared.form, claimantName:'Second Minor'}), record('guardian',guardian)];
const sharedText = await render('shared-guardian',shared);
assert.equal((sharedText.match(/, GUARDIAN\b/g)||[]).length,1);
assert.equal((sharedText.match(/PHOTOGRAPHS AND FINGERPRINTS AS PER SECTION 32A/g)||[]).length,2);
console.log('PASS Sale v17 ' + count + ' downloads, independent source owners, historical percentages, representatives and minor registration form.');
