import { describe, expect, it } from 'vitest';
import { uiText } from './ui-language/text';
import { teluguMoneyWords } from './ui-language/money-words';
import { PARTY_CAPACITY_OPTIONS } from './fields';
import catalogue from './ui-language/te.json';
import overrides from './ui-language/te-overrides.json';

describe('single-language application captions', () => {
  it('selects one caption for historical bilingual party choices without changing their values', () => {
    const values = [...PARTY_CAPACITY_OPTIONS];
    for (const value of values) {
      expect(uiText(value, 'en')).not.toMatch(/[\u0C00-\u0C7F]/u);
      expect(uiText(value, 'te')).toMatch(/[\u0C00-\u0C7F]/u);
    }
    expect(PARTY_CAPACITY_OPTIONS).toEqual(values);
  });
  it('keeps names, source-script identifiers, punctuation and unknown content intact', () => {
    for (const value of ['6-2-24/అ', 'SURVEY/21A', 'SAMPATH  GUNDLAPELLI', '123456789012', 'Customer (తెలుగు పేరు)', 'Source quotation\n  with its original spacing.']) {
      expect(uiText(value, 'en')).toBe(value);
      expect(uiText(value, 'te')).toBe(value);
    }
  });
  it('localizes dynamic counts without losing or changing their numbers', () => {
    expect(uiText('Step 5 of 11', 'te')).toBe('దశ 5 / 11');
    expect(uiText('3 of 11 sections complete', 'te')).toBe('11 విభాగాల్లో 3 పూర్తయ్యాయి');
    expect(uiText('Step 5 of 11', 'en')).toBe('Step 5 of 11');
  });
  it('keeps every dynamic placeholder in the bundled catalogue', () => {
    const tokens = (text: string) => (text.match(/\{\{\d+\}\}/g) || []).sort();
    for (const [key, value] of Object.entries({ ...catalogue, ...overrides })) {
      expect(tokens(value), key).toEqual(tokens(key));
    }
  });
  it('shows entered amounts in Telugu words without modifying the English deed wording', () => {
    expect(teluguMoneyWords('Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Rupees Only')).toBe('పన్నెండు లక్షల ముప్పై నాలుగు వేల ఐదు వందల అరవై ఏడు రూపాయలు మాత్రమే');
    expect(uiText('One Hundred Rupees Only', 'te')).toBe('వంద రూపాయలు మాత్రమే');
    expect(uiText('One Hundred Rupees Only', 'en')).toBe('One Hundred Rupees Only');
    expect(teluguMoneyWords('not a monetary amount')).toBeNull();
  });
});
