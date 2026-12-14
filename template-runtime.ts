import { scheduleRecords, linkDocumentRecordsForSchedule } from './logic';
export { ALL_FIELDS, GROUPS, LINK_OPTIONS, groupsForStep } from './fields';
// Bundled for Node with a filesystem implementation of template.ts.
export { mergeValues, rewritesFor, scheduleMergesFor, deedFilename } from './merge';
export { saleAuthorityErrors, salePropertyErrors, saleVariant } from './sale-options';
export { newDraft, appStateFor, draftReducer, resolveDraft } from './source-draft';
export { applyAuthorityPerson, cleanAuthorityRead } from './authority-import';
export { poaValues, poaRelationshipErrors } from './poa-options';
export { initialState, partyRecords } from './logic';
export { newPayment, MODES } from './payments';
export { PLACEMENT_CATALOG } from './template-placement';
export { DEED_PRESERVATION_VERSION, preservationProfileFor } from './deed-preservation';
export { TEMPLATE_VERSIONS } from './legal-registry';
export { TEMPLATE_FAMILIES, libraryFamilyFor } from './template-library-families';
export { formatDeedTemplateEmphasis, validateDeedTemplate, loadTitleAmendmentTemplates, titleAmendmentPreview } from './docx';
export { validateReleaseTemplate, fillReleaseDeed, validateReconveyanceTemplate, fillReconveyanceDeed, validateGeneralPoaTemplate, fillGeneralPoaDeed, validateAgreementSaleGpaTemplate, fillAgreementSaleGpaDeed, validateSaleDeedTemplate, validateGiftDeedTemplate, validateMunicipalGiftTemplate, fillGiftDeed, fillSaleDeed, readZip, writeZip, docxToText, templateBindingCatalog, inspectTemplateFields, replaceRunText } from './docx';
export { validateFieldContract, canonicalContract, EMPTY_FIELD_CONTRACT } from './template-fields';
import type { DeedTemplateSource } from './docx';
import { initialState, type AppState } from './logic';
import { mergeValues, rewritesFor, scheduleMergesFor, variantFor } from './merge';
import { newPayment } from './payments';
import { newStructureDetail } from './fields';
import { compileDeed, renderArtifact } from './deed-compiler';
import { templateRecords } from './template-field-values';
import { EMPTY_FIELD_CONTRACT } from './template-fields';
import { DEED_DEFINITIONS } from './instruments';
import { TEMPLATE_FAMILIES, type TemplateFamilyId } from './template-library-families';

export const sampleCases = [
  ['plot', 'Vacant plot', 'Vacant Plot', ''], ['open', 'Open place', 'Open Place', ''],
  ['part', 'Part open place', 'Part open place', ''], ['house', 'House', 'Residential', ''],
  ['dismantled', 'Dismantled house', 'Demolished', ''], ['flat-finished', 'Finished flat', 'Flat', 'Finished'],
  ['flat-semi', 'Semi-finished flat', 'Flat', 'Semi-Finished'], ['multiple', 'Multiple parties and properties', 'Vacant Plot', ''],
];
export const saleMatrixCases = ['ordinary', 'gpa', 'agpa'].flatMap(mode => [
  ['plot', 'Vacant plot', 'Vacant Plot', ''], ['open', 'Open place', 'Open Place', ''],
  ['part', 'Part open place', 'Part open place', ''], ['dismantled', 'Demolished house', 'Demolished', ''],
  ['house-finished', 'Finished house', 'Residential', 'Finished'], ['house-semi', 'Semi-finished house', 'Residential', 'Semi-Finished'],
  ['flat-finished', 'Finished flat', 'Flat', 'Finished'], ['flat-semi', 'Semi-finished flat', 'Flat', 'Semi-Finished'],
].map(item => [`${mode}-${item[0]}`, `${mode.toUpperCase()} — ${item[1]}`, item[2], item[3]]));
const nonSaleSampleCases = {
  gift: [['family-gift', 'Family'], ['non-family-gift', 'Non-family'], ['gift-to-trust-or-charity', 'Trust or charity']],
  'municipal-gift': [['municipal-gift', 'Municipal Gift']],
  agreement_of_sale: [['with-possession', 'With Possession'], ['without-possession', 'Without Possession']],
  power_of_attorney: [['general-power-of-attorney', 'General Power of Attorney'], ['general-power-of-attorney-family', 'General Power of Attorney Family']],
  partition: [['co-owner-partition', 'Co-owner Partition'], ['family-partition', 'Family Partition']],
  release: [['co-owner-release', 'Co-owner Release'], ['family-release', 'Family Release']],
  reconveyance: [['title-deed', 'TITLE DEED'], ['mortgage-deed-person-to-person-and-bank-to-person', 'MORTGAGE DEED (PERSON TO PERSON and bank to person)']],
};

export function sampleCasesFor(contract = EMPTY_FIELD_CONTRACT, validation?: { saleOpenings?: boolean; releaseTemplate?: boolean }, family: TemplateFamilyId = 'sale') {
  if (family !== 'sale') {
    const properties = family === 'municipal-gift' ? sampleCases.slice(0, 5).filter(([id]) => id !== 'house') : sampleCases;
    return nonSaleSampleCases[family].flatMap(([variant, label]) => properties.map(([id, property]) => [`${variant}--${id}`, `${label} — ${property}`]));
  }
  const multiple = sampleCases.find(item => item[0] === 'multiple')!;
  if (validation?.releaseTemplate) return [...saleMatrixCases.filter(([id]) => id.startsWith('ordinary-')), multiple];
  const cases = validation?.saleOpenings ? [...saleMatrixCases, multiple] : sampleCases;
  return contract.fields.some(field => field.scope === 'party') ? [...cases, ['entity', 'Company vendor', 'Vacant Plot', '']] : cases;
}

export async function renderSample(id: string, source: DeedTemplateSource, family: TemplateFamilyId = 'sale'): Promise<Uint8Array> {
  const contract = source.kind === 'built-in' ? EMPTY_FIELD_CONTRACT : source.fieldContract || EMPTY_FIELD_CONTRACT;
  const [variantKey, property] = id.split('--');
  const variant = family === 'sale' ? undefined : nonSaleSampleCases[family].find(([key]) => key === variantKey);
  const state = sampleState(variant ? property : id);
  const legacyReleaseSample = family === 'sale' && source.kind === 'custom' && source.validation.releaseTemplate;
  const instrumentId = legacyReleaseSample ? 'release' : TEMPLATE_FAMILIES[family].instrumentId;
  state.deedType=DEED_DEFINITIONS[instrumentId].legacyType;
  if (variant) {
    const definition = DEED_DEFINITIONS[instrumentId];
    state.deedType = definition.legacyType;
    state.draft = variant[1];
  }
  if (instrumentId === 'partition') {
    state.additionalClaimants = [];
    const ids = [state.primaryExecutantId || 'primary', ...state.additionalExecutants.map(record => record.id)];
    if (ids.length < 2) { ids.push('partition-second'); state.additionalExecutants.push({ id: 'partition-second', values: { ...state.form, executantName: 'SECOND SAMPLE PARTITIONER' }, docNames: [] }); }
    const original = scheduleRecords(state)[0];
    state.form.partitionDeclaredValue = '1000000';
    state.additionalSchedules = ids.slice(1).map((id, index) => ({ ...original, id: 'partition-part-' + index, values: { ...original.values, partitionDeclaredValue: '500000' } }));
    state.partitionData = { familyRelationship: 'family members', schedules: ids.map((id, index) => ({ id: 'partition-schedule-' + index, partitionerId: id, partIds: [index === 0 ? 'primary' : 'partition-part-' + (index - 1)], setDescription: index === 0 ? 'Original' : 'Duplicate' })) };
    let titleRecords = linkDocumentRecordsForSchedule(state, 'primary').filter(record => record.values.linkDocNo);
    if (!titleRecords.length) titleRecords = [{ id: 'sample-partition-title', docNames: [], values: { linkOption: 'linkDoc', linkDocType: 'Sale Deed', linkDocNo: '1234/2020', linkDocDate: '2020-01-02', linkSro: 'Sample SRO', linkSroCode: '101' } }];
    const partIds = state.partitionData.schedules.flatMap(schedule => schedule.partIds);
    state.linkRecordsBySchedule = Object.fromEntries(partIds.map((partId, index) => [
      partId, titleRecords.map(record => ({ ...structuredClone(record), id: `partition-title-${index}-${record.id}` })),
    ]));
    if (original.structureDetails) state.structureDetailsBySchedule = Object.fromEntries(
      partIds.map(partId => [partId, structuredClone(original.structureDetails!)]),
    );
  }
  if (instrumentId === 'release') {
    state.deedType = 'Release';
    if (legacyReleaseSample) state.draft = 'Co-owner Release';
    state.form.totalPropertyValue = '3000000';
    state.releaseData = { releasedBySchedule: { primary: { primary: '1/3' } } };
    if (variantKey === 'family-release') state.releaseData.relationships = ['primary', ...state.additionalExecutants.map(party => party.id)].map(releasorId => ({ id: `relation-${releasorId}`, releasorId, releaseeId: 'primary', wording: 'sister' }));
  }
  if (instrumentId === 'gift') {
    state.form.giftRelationship = 'daughter';
    state.draft=variantKey==='municipal-gift'?'Municipal Gift':variantKey==='non-family-gift'?'Non-family Gift':variantKey==='gift-to-trust-or-charity'?'Gift to Trust or Charity':'Family Gift';
  }
  if (instrumentId === 'power_of_attorney') {
    state.form.poaRelationship = 'son';
    state.additionalClaimants = state.additionalClaimants.map(party => ({ ...party, values: { ...party.values, poaRelationship: 'daughter' } }));
  }
  if (instrumentId === 'reconveyance') {
    Object.assign(state.form, { bankName: 'SAMPLE BANK', bankBranch: 'Central', officialDesignation: 'Manager', mortgagePartyMode: 'bank-to-person' });
    if(source.kind==='library'&&source.versionId==='reconveyance-person-v2')Object.assign(state.form,{bankName:'',bankBranch:'',officialDesignation:'',mortgagePartyMode:'person-to-person'});
    if(source.kind==='library'&&source.versionId==='reconveyance-deed-v3'&&state.additionalExecutants.length){
      Object.assign(state.form,{executantPartyType:'Company',executantEntityName:'SAMPLE BANK COMPANY'});
      state.additionalExecutants=state.additionalExecutants.map((record,index)=>({...record,values:{...record.values,executantPartyType:'Company',executantEntityName:'SAMPLE BANK COMPANY '+(index+2)}}));
    }
    state.linkRecordsBySchedule = Object.fromEntries(['primary', ...state.additionalSchedules.map(schedule => schedule.id)].map((key, index) => [key, [{
      id: 'mortgage-' + key, docNames: [],
      values: { linkOption: 'linkDoc', linkDocNo: `${1234 + index}/2025`, linkDocDate: '2025-01-02', linkSro: 'Sample SRO', linkSroCode: '101', mortgageAmount: '100000', mortgageInterestAmount: '0' },
    }]]));
  }
  const mode = state.saleDocument || 'ordinary';
  const records = templateRecords(state);
  const customValues: Record<string, Record<string, string>> = {};
  for (const field of contract.fields) {
    customValues[field.id] = {};
    for (const [index, record] of records.entries()) {
      if (field.existingPlaceholder && !record.values[field.existingPlaceholder]) record.values[field.existingPlaceholder] = field.sampleValue || (field.type === 'date' ? '13-10-2026' : field.type === 'currency' || field.type === 'number' ? '1000' : 'SAMPLE VALUE');
      customValues[field.id][record.id] = field.type === 'text' || field.type === 'multiline' ? `${field.sampleValue} ${index + 1}` : field.sampleValue;
    }
  }
  const variantId = variant?.[0] || (legacyReleaseSample ? 'co-owner-release' : mode === 'gpa' ? 'sale-deed-by-gpa-holder' : mode === 'agpa' ? 'sale-through-existing-agpa' : DEED_DEFINITIONS.sale.variants[0].id);
  const compiled = compileDeed({ state, instrumentId, variantId, snapshotHash: 'synthetic-sample', values: mergeValues(state), schedules: scheduleMergesFor(state), rewrites: rewritesFor(state), unresolvedWarnings: [], templateFieldData: { records, values: customValues } }, source);
  const { result } = await renderArtifact(compiled, 'docx');
  if (result.unmapped.length) throw new Error(`Unmapped sample placeholders: ${result.unmapped.join(', ')}`);
  return new Uint8Array(await result.blob.arrayBuffer());
}

export function sampleState(id: string): AppState {
  id = id.replace(':', '-');
  const item = [...saleMatrixCases, ...sampleCases, ['entity', 'Company vendor', 'Vacant Plot', '']].find(item => item[0] === id);
  if (!item) throw new Error('Unknown sample.');
  const form = { ...initialState.form, executionDate: '2026-10-13', executantName: 'SAMPLE VENDOR', executantRelativeName: 'SAMPLE PARENT', executantRelation: 'S/O', executantAge: '45', executantDob: '1981-01-02', executantAadhaar: '444455556666', executantOccupation: 'Business', executantHNo: '1-1', executantVillage: 'Sample Village', executantMandal: 'Sample Mandal', executantDistrict: 'Sample District', executantState: 'Telangana', executantPinCode: '500001', claimantName: 'SAMPLE PURCHASER', claimantRelativeName: 'SAMPLE PARENT', claimantRelation: 'S/O', claimantAge: '35', claimantOccupation: 'Business', claimantHNo: '2-2', claimantVillage: 'Sample Village', claimantMandal: 'Sample Mandal', claimantDistrict: 'Sample District', claimantState: 'Telangana', claimantPinCode: '500001', propState: 'Telangana', consid: '1500000', stampValue: '100', extentSqYards: '200', extentSqMeters: '167.22', surveyNo: '123', plotNo: '10', bearingHNo: '3-3', nearHNo: '3-4', locality: 'Sample Locality', village: 'Sample Village', mandal: 'Sample Mandal', district: 'Sample District', state: 'Telangana', pinCode: '500001', sro: 'Sample SRO', districtRegistrar: 'Sample Registrar', boundaryNorth: 'Road', boundarySouth: 'Plot 11', boundaryEast: 'Plot 12', boundaryWest: 'Road', flatStage: item[2] === 'Flat' ? item[3] : '', houseStage: item[2] === 'Residential' ? item[3] || 'Finished' : '', flatAgeYears: '5', flatNo: '101', flatFloorNo: 'First', apartmentName: 'SAMPLE APARTMENTS', superBuiltUpAreaSqFt: '1000', udsSqYards: '30', parkingAreaSqFt: '75', stiltFloors: '1', upperFloors: '4', flatBoundaryNorth: 'Corridor', flatBoundarySouth: 'Flat 102', flatBoundaryEast: 'Open to sky', flatBoundaryWest: 'Open to sky', roofMaterial: 'R.C.C. Building', constructionDescription: 'Framed with pillars & beams', taxesPerAnnum: '1000', annualRentalValue: '12000', localAuthorityType: 'Municipality' };
  const state: AppState = { ...initialState, category: item[2], form, payments: [{ ...newPayment('cash'), amount: '1500000' }] };
  const structure = { totalFloors: '2', rows: [
    { ...newStructureDetail(), floorNo: 'Ground', structureType: 'Framed with walls only', stage: 'Finished', buildingAge: '10', builtUpAreaSqFt: '800' },
    { ...newStructureDetail(), floorNo: 'First', structureType: 'Framed with walls only', stage: 'Finished', buildingAge: '5', builtUpAreaSqFt: '600' },
  ] };
  const mode = id.startsWith('gpa-') ? 'gpa' : id.startsWith('agpa-') ? 'agpa' : 'ordinary';
  state.saleDocument = mode;
  if (mode !== 'ordinary') state.saleAuthority = { documentNo: 'AUTH-42', documentDate: '2025-01-02', sro: 'AUTHORITY SRO', sroCode: 'AUTH-SRO-CODE', adjustedAmount: '50000', attorneys: [{ id: 'agent', principalIds: ['primary'], values: { Name: 'SAMPLE ATTORNEY', Relation: 'S/O', RelativeName: 'ATTORNEY PARENT', Dob: '1980-02-03', Age: '46', Occupation: 'Business', HNo: '7-7', Village: 'Agent Village', Mandal: 'Agent Mandal', District: 'Agent District', State: 'Telangana', PinCode: '500002', Aadhaar: '111122223333' } }] };
  if (item[2] === 'Residential') state.structureDetailsBySchedule = { primary: { ...structure, rows: structure.rows.map(row => ({ ...row, stage: item[3] || 'Finished' })) } };
  if (id === 'house') state.structureDetailsBySchedule = { primary: structure };
  if (id === 'multiple') {
    state.additionalExecutants = [{ id: 'seller-2', values: { ...form, executantName: 'SECOND SAMPLE VENDOR' }, docNames: [] }];
    state.additionalClaimants = [{ id: 'buyer-2', values: { ...form, claimantName: 'SECOND SAMPLE PURCHASER' }, docNames: [] }];
    state.additionalSchedules = [{ id: 'property-2', category: 'Residential', unit: 'Sq. Yards', values: { ...form, bearingHNo: '5-5', houseStage:'Finished' }, docNames: [] }];
    state.structureDetailsBySchedule = { 'property-2': structure };
    state.vendorSharesBySchedule = { primary: { primary: '50', 'seller-2': '50' }, 'property-2': { primary: '50', 'seller-2': '50' } };
    state.vendeeSharesBySchedule = { primary: { primary: '50', 'buyer-2': '50' }, 'property-2': { primary: '50', 'buyer-2': '50' } };
  }
  if (id === 'entity') { state.form = { ...state.form, executantPartyType: 'Company', executantEntityName: 'SAMPLE COMPANY', executantEntityAddress: 'SAMPLE OFFICE', executantCompanyCin: 'SAMPLE-CIN' }; }
  return state;
}

export { compileDeed, renderArtifact } from './deed-compiler';

export { compileStructuredTemplate, renderStructuredTemplate, separateStructuredReview } from './structured-template';
export { structuredSavedFieldAliases } from './structured-template-aliases';
export { structuredSavedFieldCatalog } from './structured-template-aliases';

export { prepareSaleTemplatePilot, renderSaleTemplatePilot, SALE_PILOT_SOURCE_HASH, SALE_PILOT_VERSION } from './sale-template-pilot';

export { prepareReleaseTemplatePilot, renderReleaseTemplatePilot, RELEASE_PILOT_SOURCE_HASH, RELEASE_PILOT_VERSION } from './release-template-pilot';

export { prepareGiftTemplatePilot, renderGiftTemplatePilot, GIFT_PILOT_SOURCE_HASH, GIFT_PILOT_VERSION } from './gift-template-pilot';

export { prepareMunicipalGiftTemplatePilot, renderMunicipalGiftTemplatePilot, MUNICIPAL_GIFT_PILOT_SOURCE_HASH, MUNICIPAL_GIFT_PILOT_VERSION } from './municipal-gift-template-pilot';

export { prepareReconveyanceTemplatePilot, renderReconveyanceTemplatePilot, RECONVEYANCE_PILOT_SOURCE_HASHES, RECONVEYANCE_PILOT_VERSION } from './reconveyance-template-pilot';

export { prepareAgreementSaleGpaTemplatePilot, renderAgreementSaleGpaTemplatePilot, AGREEMENT_SALE_GPA_PILOT_SOURCE_HASH, AGREEMENT_SALE_GPA_PILOT_VERSION } from './agreement-sale-gpa-template-pilot';

export { prepareGeneralPoaTemplatePilot, renderGeneralPoaTemplatePilot, GENERAL_POA_PILOT_SOURCE_HASH, GENERAL_POA_PILOT_VERSION } from './general-poa-template-pilot';

export { STRUCTURED_RELEASE_ID, STRUCTURED_RELEASE_VERSIONS, structuredReleaseKey, structuredReleaseKeyForVersion, prepareStructuredRelease, renderStructuredRelease } from './structured-template-release';

export { DEED_DEFINITIONS } from './instruments';

export { appendRegistrationPlans } from './docx';
