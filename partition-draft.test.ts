import { describe, expect, it } from 'vitest';
import { appStateFor, draftReducer, newDraft } from './source-draft';
import { scheduleRecords } from './logic';

describe('Partition draft grouping', () => {
  const create = () => draftReducer(newDraft(), { type: 'instrument', instrumentId: 'partition' });
  it('creates two corresponding schedules with a blank part each', () => {
    const draft = create();
    expect(draft.partitionData?.schedules).toHaveLength(2);
    expect(draft.partitionData?.schedules.map((schedule) => schedule.partIds.length)).toEqual([
      1, 1,
    ]);
    expect(appStateFor(draft).additionalExecutants).toHaveLength(1);
  });
  it('retains property facts while switching to cash and reopens the cash selection without a new part', () => {
    let draft = create();
    const second = draft.partitionData!.schedules[1];
    draft = draftReducer(draft, { type: 'manual', key: `property|${second.partIds[0]}|village`, value: 'Warangal' });
    draft = draftReducer(draft, { type: 'partition-data', value: { ...draft.partitionData!, schedules: draft.partitionData!.schedules.map(schedule => schedule.id === second.id ? { ...schedule, allotmentType: 'cash', cashSettlement: { amount: '100000', payerIds: [draft.partitionData!.schedules[0].partitionerId], status: 'payable', method: 'Cash', date: '', reference: '' } } : schedule) } });
    draft = draftReducer(draft, { type: 'partition-select-schedule', id: second.id });
    expect(appStateFor(draft).additionalSchedules.some(record => record.id === second.partIds[0])).toBe(true);
    expect(scheduleRecords(appStateFor(draft)).some(record => record.id === second.partIds[0])).toBe(false);
    const restored = draftReducer(newDraft(), { type: 'load', draft: JSON.parse(JSON.stringify(draft)) });
    expect(restored.partitionData).toEqual(draft.partitionData);
    expect(restored.manual[`property|${second.partIds[0]}|village`]).toBe('Warangal');
    const property = draftReducer(restored, { type: 'partition-data', value: { ...restored.partitionData!, schedules: restored.partitionData!.schedules.map(schedule => ({ ...schedule, allotmentType: 'property' })) } });
    expect(scheduleRecords(appStateFor(property)).some(record => record.id === second.partIds[0])).toBe(true);
  });
  it('adds a part to the selected schedule and keeps it after reload', () => {
    let draft = create();
    const second = draft.partitionData!.schedules[1];
    draft = draftReducer(draft, { type: 'active-property', id: second.partIds[0] });
    draft = draftReducer(draft, { type: 'add-property', id: 'extra-part' });
    expect(draft.partitionData!.schedules[0].partIds).toEqual(['primary']);
    expect(draft.partitionData!.schedules[1].partIds).toContain('extra-part');
    const restored = draftReducer(newDraft(), {
      type: 'load',
      draft: JSON.parse(JSON.stringify(draft)),
    });
    expect(restored.partitionData).toEqual(draft.partitionData);
  });
  it('reorders parties and parts without transferring ownership', () => {
    let draft = create();
    const original = structuredClone(draft.partitionData!.schedules);
    draft = draftReducer(draft, {
      type: 'record-order', scope: 'executant',
      ids: original.map((schedule) => schedule.partitionerId).reverse(),
    });
    expect(draft.partitionData!.schedules).toEqual([...original].reverse());
    draft = draftReducer(draft, { type: 'add-property', id: 'second-part' });
    const owner = draft.partitionData!.schedules.find((schedule) => schedule.partIds.includes('second-part'))!;
    draft = draftReducer(draft, { type: 'partition-move-part', direction: -1 });
    const moved = draft.partitionData!.schedules.find((schedule) => schedule.id === owner.id)!;
    expect(moved.partitionerId).toBe(owner.partitionerId);
    expect(moved.partIds).toEqual([...owner.partIds].reverse());
    const loaded = draftReducer(newDraft(), { type: 'load', draft: JSON.parse(JSON.stringify(draft)) });
    expect(loaded.partitionData).toEqual(draft.partitionData);
  });
  it('adds a party with its own schedule and part, then removes its records together', () => {
    let draft = draftReducer(create(), { type: 'add-party', role: 'executant', record: 'third' });
    const third = draft.partitionData!.schedules[2];
    expect(third.partitionerId).toBe('third');
    draft = draftReducer(draft, {
      type: 'manual',
      key: `property|${third.partIds[0]}|village`,
      value: 'Warangal',
    });
    draft = draftReducer(draft, { type: 'remove-party', role: 'executant', record: 'third' });
    expect(draft.partitionData!.schedules).toHaveLength(2);
    expect(draft.propertyIds).not.toContain(third.partIds[0]);
    expect(Object.values(draft.manual)).not.toContain('Warangal');
  });
  it('keeps a legacy property unassigned for explicit review', () => {
    const saved = {
      ...newDraft(),
      instrumentId: 'partition' as const,
      manual: { 'property|primary|village': 'Hyderabad' },
    };
    const draft = draftReducer(newDraft(), { type: 'load', draft: saved });
    expect(
      draft.partitionData!.schedules.every((schedule) => !schedule.partIds.includes('primary')),
    ).toBe(true);
    expect(draft.manual['property|primary|village']).toBe('Hyderabad');
    const second = draft.partitionData!.schedules[1];
    const selected = draftReducer(draft, { type: 'partition-select-schedule', id: second.id });
    expect(selected.partitionData!.schedules[1].partIds).toHaveLength(1);
    expect(selected.partitionData!.schedules[0].partIds).toHaveLength(0);
    expect(selected.manual['property|primary|village']).toBe('Hyderabad');
  });
  it('copies a title to another part without linking subsequent edits', () => {
    let draft = create();
    const targetPartId = draft.partitionData!.schedules[1].partIds[0];
    draft = draftReducer(draft, {
      type: 'manual',
      key: 'link|primary|linkDocNo',
      value: '1234/2020',
    });
    draft = draftReducer(draft, {
      type: 'partition-copy-title',
      sourceRecordId: 'primary',
      targetPartId,
    });
    const copyId = Object.keys(draft.linkPropertyRecords).find(
      (id) => draft.linkPropertyRecords[id] === targetPartId,
    )!;
    expect(draft.manual[`link|${copyId}|linkDocNo`]).toBe('1234/2020');
    draft = draftReducer(draft, {
      type: 'manual',
      key: `link|${copyId}|linkDocNo`,
      value: 'Edited independently',
    });
    expect(draft.manual['link|primary|linkDocNo']).toBe('1234/2020');
  });
});
