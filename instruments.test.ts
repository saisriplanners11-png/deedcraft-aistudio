import { describe, expect, it } from 'vitest';
import { deedVariantId } from './deed-variant';
import { DEED_DEFINITIONS, INSTRUMENT_IDS } from './instruments';
import { LEGAL_REFERENCES, releaseGate, validateRegistry } from './legal-registry';
import { appStateFor, draftReducer, newDraft } from './source-draft';
import { compileDeed } from './deed-compiler';

describe('multi-instrument registry', () => {
  it('resolves every dashboard label to its saved variant without changing the draft', () => {
    for (const definition of Object.values(DEED_DEFINITIONS)) for (const variant of definition.variants) {
      const draft = {...newDraft(), instrumentId: definition.id, variantId: variant.id};
      const before = JSON.stringify(draft);
      const state = appStateFor(draft);
      expect(deedVariantId(definition.id, state.draft)).toBe(variant.id);
      expect(JSON.stringify(draft)).toBe(before);
    }
    expect(deedVariantId('gift', 'Non-family Gift')).toBe('non-family-gift');
    expect(deedVariantId('reconveyance', 'MORTGAGE DEED (PERSON TO PERSON and bank to person)')).toBe('mortgage-deed-person-to-person-and-bank-to-person');
    expect(deedVariantId('gift', 'MORTGAGE DEED')).toBeUndefined();
    expect(deedVariantId('reconveyance', 'Others')).toBeUndefined();
  });
  it('registers all seventeen committed instrument families with valid workflow contracts', () => {
    expect(INSTRUMENT_IDS).toHaveLength(17);
    expect(validateRegistry()).toEqual([]);
    for (const definition of Object.values(DEED_DEFINITIONS)) {
      expect(definition.variants.length).toBeGreaterThan(0);
      expect(definition.roles.length).toBeGreaterThan(0);
      expect(definition.validationRules.map(rule => rule.id)).not.toContain('professional-approval');
    }
  });

  it('fails closed for instruments without an approved supplied reference', () => {
    expect(releaseGate('sale', DEED_DEFINITIONS.sale.variants[0].id).ready).toBe(true);
    expect(releaseGate('gift', 'family-gift').ready).toBe(true);
    for (const variant of DEED_DEFINITIONS.gift.variants) expect(releaseGate('gift', variant.id).ready).toBe(true);
    expect(releaseGate('will').reasons[0]).toMatch(/approved legal reference/i);
    expect(releaseGate('reconveyance', 'title-deed').ready).toBe(true);
    expect(releaseGate('release','family-release').ready).toBe(true);
    expect(releaseGate('release','co-owner-release').ready).toBe(true);
    expect(releaseGate('partition', 'family-partition').ready).toBe(true);
    expect(releaseGate('partition', 'co-owner-partition').ready).toBe(true);
    expect(LEGAL_REFERENCES).toHaveLength(26);
    expect(releaseGate('partition', 'co-owner-partition').reference?.templateVersionId).toBe('partition-deed-v2');
  });

  it('persists instrument and definition version through source-backed projections', () => {
    const start = newDraft();
    const gift = draftReducer(start, { type: 'instrument', instrumentId: 'gift', variantId: DEED_DEFINITIONS.gift.variants[1].id });
    const state = appStateFor(gift);
    expect(gift.instrumentId).toBe('gift');
    expect(gift.definitionVersion).toBe(DEED_DEFINITIONS.gift.version);
    expect(state.deedType).toBe('Gift');
    expect(state.draft).toBe(DEED_DEFINITIONS.gift.variants[1].label);
  });
});

describe('generation safeguards', () => {
  it('allows compilation without professional approval but blocks unonboarded deeds', () => {
    const common = { variantId: DEED_DEFINITIONS.sale.variants[0].id, snapshotHash: 'hash', values: {}, schedules: [], unresolvedWarnings: [] };
    expect(compileDeed({ ...common, instrumentId: 'sale' }).templateVersionId).toBe('sale-deed-v12');
    for (const variant of DEED_DEFINITIONS.gift.variants) expect(compileDeed({ ...common, instrumentId: 'gift', variantId: variant.id }).templateVersionId).toBe(variant.id === 'municipal-gift' ? 'gift-municipal-v4' : 'gift-deed-v7');
    expect(() => compileDeed({ ...common, instrumentId: 'will' })).toThrow(/approved legal reference/i);
  });
});


it('keeps Agreement of Sale Cum GPA variant identifiers and both legacy names compatible', async () => {
  const { instrumentIdForLegacyType } = await import('./instruments');
  const definition = DEED_DEFINITIONS.agreement_of_sale;
  expect(definition.label).toBe('Agreement of Sale Cum GPA');
  expect(definition.variants).toEqual([{ id: 'without-possession', label: 'Without Possession' }, { id: 'with-possession', label: 'With Possession' }]);
  for (const name of ['Agreement of Sale', 'Agreement of Sale Cum GPA']) expect(instrumentIdForLegacyType(name)).toBe('agreement_of_sale');
  for (const variant of definition.variants) expect(compileDeed({ instrumentId: 'agreement_of_sale', variantId: variant.id, snapshotHash: '', values: {}, schedules: [], unresolvedWarnings: [] }).templateVersionId).toBe('agreement-sale-gpa-v5');
});
