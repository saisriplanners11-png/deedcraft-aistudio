import { describe, expect, it } from 'vitest';
import { partitionScheduleLetter, partitionValuation, partitionCashErrors, PARTITION_SET_NAMES, partitionSetName, partitionSetDescription, partitionDocumentSets, partitionSetCount, type PartitionData } from './partition';

const data: PartitionData = {
  familyRelationship: '',
  schedules: [
    { id: 'a', partitionerId: 'one', partIds: ['a1', 'a2'], setDescription: 'Original' },
    { id: 'b', partitionerId: 'two', partIds: ['b1'], setDescription: 'Duplicate' },
    { id: 'c', partitionerId: 'three', partIds: ['c1'], setDescription: 'Triplicate' },
  ],
};

describe('Partition schedule valuation', () => {
  it('defaults sets to each schedule part count, supports fewer sets and caps saved counts', () => {
    const draft = structuredClone(data);
    expect(partitionDocumentSets(draft).map(set => [set.description, set.partitionerId])).toEqual([
      ['ORIGINAL', 'one'], ['ORIGINAL', 'one'], ['DUPLICATE', 'two'], ['TRIPLICATE', 'three'],
    ]);
    draft.schedules[0].documentSetCount = 1;
    expect(partitionDocumentSets(draft)).toHaveLength(3);
    draft.schedules[0].documentSetCount = 99;
    expect(partitionSetCount(draft.schedules[0])).toBe(2);
    draft.schedules[0].partIds.pop();
    expect(partitionSetCount(draft.schedules[0])).toBe(1);
    draft.schedules[0].partIds = [];
    expect(partitionSetCount(draft.schedules[0])).toBe(0);
    draft.schedules[0].allotmentType = 'cash';
    expect(partitionSetCount(draft.schedules[0])).toBe(1);
  });
  it('preserves individual set descriptions through reduced counts and JSON restore', () => {
    const draft = structuredClone(data);
    draft.schedules[0].documentSetDescriptions = ['Original kept by Ravi', 'Second signed copy'];
    draft.schedules[0].documentSetCount = 1;
    const restored = JSON.parse(JSON.stringify(draft)) as PartitionData;
    restored.schedules[0].documentSetCount = undefined;
    expect(partitionDocumentSets(restored).slice(0, 2).map(set => set.description)).toEqual(['ORIGINAL', 'ORIGINAL']);
    expect(restored.schedules[0].documentSetDescriptions).toEqual(['Original kept by Ravi', 'Second signed copy']);
    const secondOnly = structuredClone(data);
    secondOnly.schedules[0].documentSetDescriptions = [];
    secondOnly.schedules[0].documentSetDescriptions[1] = 'Second signed copy';
    expect(partitionDocumentSets(JSON.parse(JSON.stringify(secondOnly))).slice(0, 2).map(set => set.description)).toEqual(['ORIGINAL', 'ORIGINAL']);
  });
  it('uses the supplied names for all twenty document sets and retains custom descriptions', () => {
    expect(PARTITION_SET_NAMES).toHaveLength(20);
    expect(partitionSetName(2)).toBe('TRIPLICATE');
    expect(partitionSetName(13)).toBe('QUATTUORDECUPLICATE');
    expect(partitionSetName(19)).toBe('VIGINTUPLICATE');
    expect(partitionSetName(20)).toBe('SET 21');
    expect(partitionSetDescription('Set 4', 3)).toBe('QUADRUPLICATE');
    expect(partitionSetDescription('Original', 0)).toBe('ORIGINAL');
    expect(partitionSetDescription('Original retained by Ravi', 0)).toBe('Original retained by Ravi');
  });
  it('values a cash-only middle party and ignores its retained property parts', () => {
    const cash = structuredClone(data);
    cash.schedules[1].allotmentType = 'cash';
    cash.schedules[1].cashSettlement = { amount: '15.25', payerIds: ['one', 'three'], status: 'paid', method: 'UPI', date: '2026-12-12', reference: 'REF123' };
    const result = partitionValuation(cash, { a1: '20', a2: '15.25', c1: '10.10' });
    expect(result.errors).toEqual([]);
    expect(result.chargeablePaise).toBe(2535n);
    expect(partitionCashErrors(cash)).toEqual([]);
    cash.schedules[1].cashSettlement.payerIds = ['missing'];
    cash.schedules[1].cashSettlement.date = '2026-02-30';
    expect(partitionCashErrors(cash).join(' ')).toContain('paying partitioner');
    expect(partitionCashErrors(cash).join(' ')).toContain('valid complete payment date');
  });
  it('compares complete schedules rather than individual parts', () => {
    const result = partitionValuation(data, { a1: '20', a2: '15.25', b1: '30', c1: '10.10' });
    expect(result.excludedScheduleId).toBe('a');
    expect(result.chargeablePaise).toBe(4010n);
    expect(result.chargeableDescription).toBe('“B” & “C”');
  });
  it('excludes only the earliest of equal maximum schedules', () => {
    const result = partitionValuation(data, { a1: '10', a2: '20', b1: '30', c1: '30' });
    expect(result.excludedScheduleId).toBe('a');
    expect(result.chargeablePaise).toBe(6000n);
  });
  it('leaves incomplete values unresolved', () => {
    expect(partitionValuation(data, { a1: '10', b1: '30', c1: '20' }).chargeablePaise).toBeNull();
  });
  it('rejects property parts assigned to multiple schedules', () => {
    const duplicate = structuredClone(data);
    duplicate.schedules[1].partIds = ['a1'];
    expect(
      partitionValuation(duplicate, { a1: '10', a2: '10', c1: '10' }).errors.join(' '),
    ).toContain('duplicate property');
  });
  it('supports schedule letters after Z', () => {
    expect(partitionScheduleLetter(26)).toBe('AA');
    expect(partitionScheduleLetter(51)).toBe('AZ');
  });
});
