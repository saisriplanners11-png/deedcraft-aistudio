import { describe, expect, it } from 'vitest';
import { formatManualDeedText } from './place-names';

describe('manual deed text casing', () => {
  it('formats eligible typed fields with the Locality convention and preserves spacing', () => {
    expect(formatManualDeedText({ id: 'locality', label: 'Locality' }, 'sri  SAI nagar ')).toBe('Sri  Sai Nagar ');
    expect(formatManualDeedText({ id: 'executantVillage', label: 'Village' }, 'new village')).toBe('New Village');
    expect(formatManualDeedText({ id: 'boundaryNorth', label: 'North' }, 'ghmc park-road')).toBe('GHMC Park-Road');
    expect(formatManualDeedText({ id: 'claimantOccupation', label: 'Occupation' }, 'SOFTWARE engineer')).toBe('Software Engineer');
  });

  it.each([
    ['plotNo', 'Plot number', 'ab-27'],
    ['surveyNo', 'Survey no(s).', '12/ab-అ'],
    ['nearHNo', 'Near / adjacent H.No.', '12-aB'],
    ['executantName', 'Full name', 'raVi kumar'],
    ['claimantRelativeName', "Father's / relative's name", 'mAhan rao'],
    ['claimantPan', 'PAN', 'abCDef1234A'],
    ['custom-1', 'Receipt number', 'aBc-42'],
    ['dimensionNorth', 'North dimension', '12 ft 6 in'],
  ])('passes %s through without Title Case', (id, label, value) => {
    expect(formatManualDeedText({ id, label }, value)).toBe(value);
  });

  it('keeps the canonical option while allowing other typed wording', () => {
    const field = { id: 'entityIdProof', label: 'ID proof', type: 'select' as const, allowCustom: true, options: ['PAN', 'Registration certificate'] };
    expect(formatManualDeedText(field, 'registration certificate')).toBe('Registration certificate');
    expect(formatManualDeedText(field, 'other verified record')).toBe('Other Verified Record');
  });
});
