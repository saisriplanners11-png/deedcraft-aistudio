import { moneyPaise } from './deed-money';
import { deedDate } from './deed-format';

export const PARTITION_SET_NAMES = [
  'ORIGINAL', 'DUPLICATE', 'TRIPLICATE', 'QUADRUPLICATE', 'QUINTUPLICATE',
  'SEXTUPLICATE', 'SEPTUPLICATE', 'OCTUPLICATE', 'NONUPLICATE', 'DECUPLICATE',
  'UNDECUPLICATE', 'DUODECUPLICATE', 'TREDECUPLICATE', 'QUATTUORDECUPLICATE',
  'QUINDECUPLICATE', 'SEXDECUPLICATE', 'SEPTENDECUPLICATE', 'OCTODECUPLICATE',
  'NOVEMDECUPLICATE', 'VIGINTUPLICATE',
] as const;

export const partitionSetName = (index: number) => PARTITION_SET_NAMES[index] || `SET ${index + 1}`;

/** Normalize previous automatic labels without replacing custom custody descriptions. */
export function partitionSetDescription(description: string, index: number): string {
  const value = description.trim();
  if (!value) return partitionSetName(index);
  const numbered = /^set\s+(\d+)$/i.exec(value);
  if (numbered && Number(numbered[1]) > 0) return partitionSetName(Number(numbered[1]) - 1);
  return PARTITION_SET_NAMES.find(name => name === value.toUpperCase()) || description;
}

export interface PartitionCashSettlement {
  amount: string;
  payerIds: string[];
  status: '' | 'paid' | 'payable';
  method: string;
  date: string;
  reference: string;
}

export interface PartitionSchedule {
  id: string;
  partitionerId: string;
  partIds: string[];
  setDescription: string;
  allotmentType?: 'property' | 'cash';
  cashSettlement?: PartitionCashSettlement;
  documentSetCount?: number;
  documentSetDescriptions?: string[];
}

export interface PartitionData {
  schedules: PartitionSchedule[];
  familyRelationship: string;
  executionSro?: string;
  executionDistrict?: string;
  executionState?: string;
  removedPartIds?: string[];
  selectedScheduleId?: string;
}

export const isCashSchedule = (schedule: PartitionSchedule) => schedule.allotmentType === 'cash';

export const partitionSetLimit = (schedule: PartitionSchedule) => isCashSchedule(schedule) ? 1 : schedule.partIds.length;
export function partitionSetCount(schedule: PartitionSchedule): number {
  const limit = partitionSetLimit(schedule);
  if (!limit) return 0;
  return schedule.documentSetCount === undefined || !Number.isInteger(schedule.documentSetCount)
    ? limit : Math.max(1, Math.min(limit, schedule.documentSetCount));
}

export function partitionDocumentSets(data: PartitionData) {
  let ordinal = 0;
  return data.schedules.flatMap((schedule, partyIndex) => Array.from({ length: partitionSetCount(schedule) }, (_, localIndex) => {
    const index = ordinal++;
    const description = partitionSetName(partyIndex);
    return { scheduleId: schedule.id, partitionerId: schedule.partitionerId, partyIndex, localIndex, index, description };
  }));
}

export function partitionCashErrors(data: PartitionData): string[] {
  return data.schedules.flatMap((schedule, index) => {
    if (!isCashSchedule(schedule)) return [];
    const cash = schedule.cashSettlement;
    const label = `Schedule ${partitionScheduleLetter(index)} cash settlement`;
    const errors: string[] = [];
    if (!cash?.payerIds.length || new Set(cash.payerIds).size !== cash.payerIds.length || cash.payerIds.some(id => id === schedule.partitionerId || !data.schedules.some(s => s.partitionerId === id)))
      errors.push(`${label}: select the paying partitioner(s).`);
    if (cash?.status !== 'paid' && cash?.status !== 'payable') errors.push(`${label}: select Received or Payable.`);
    if (!cash?.method.trim()) errors.push(`${label}: select a payment method.`);
    if (cash?.status === 'paid' && !cash.date) errors.push(`${label}: enter the payment date.`);
    if (cash?.date && (!/^\d{4}-\d{2}-\d{2}$/.test(cash.date) || !deedDate(cash.date))) errors.push(`${label}: enter a valid complete payment date.`);
    if (cash?.method && cash.method !== 'Cash' && !cash.reference.trim()) errors.push(`${label}: enter the payment reference.`);
    return errors;
  });
}

export function partitionScheduleLetter(index: number): string {
  if (!Number.isInteger(index) || index < 0) throw new Error('Invalid schedule index.');
  let remaining = index + 1;
  let result = '';
  while (remaining > 0) {
    remaining--;
    result = String.fromCharCode(65 + (remaining % 26)) + result;
    remaining = Math.floor(remaining / 26);
  }
  return result;
}

export function partitionPartLabel(data: PartitionData | undefined, partId: string): string {
  const index = data?.schedules.findIndex((schedule) => schedule.partIds.includes(partId)) ?? -1;
  if (!data || index < 0) return 'Unassigned property';
  return `Schedule ${partitionScheduleLetter(index)} — Part ${data.schedules[index].partIds.indexOf(partId) + 1}`;
}

/** Missing values remain unresolved, including when another schedule has a value. */
export function partitionValuation(data: PartitionData, partValues: Record<string, string>) {
  const errors: string[] = [];
  const owners = new Set<string>();
  const parts = new Set<string>();
  const scheduleIds = new Set<string>();
  const totals = data.schedules.map((schedule, index) => {
    const label = `Schedule ${partitionScheduleLetter(index)}`;
    if (!schedule.id || scheduleIds.has(schedule.id))
      errors.push(`${label}: missing or duplicate schedule ID.`);
    scheduleIds.add(schedule.id);
    if (!schedule.partitionerId || owners.has(schedule.partitionerId))
      errors.push(`${label}: select a distinct partitioner.`);
    owners.add(schedule.partitionerId);
    const cash = isCashSchedule(schedule);
    if (!cash && !schedule.partIds.length) errors.push(`${label}: add a property part.`);
    let total = 0n;
    let complete = cash || schedule.partIds.length > 0;
    if (cash) {
      const value = moneyPaise(schedule.cashSettlement?.amount || '');
      if (value === null || value <= 0n) {
        complete = false;
        errors.push(`${label}: enter a valid cash settlement amount greater than zero.`);
      } else total = value;
    }
    (cash ? [] : schedule.partIds).forEach((id, partIndex) => {
      if (!id || parts.has(id)) {
        errors.push(`${label}, Part ${partIndex + 1}: missing or duplicate property assignment.`);
        complete = false;
      }
      parts.add(id);
      const value = moneyPaise(partValues[id] || '');
      if (value === null) {
        complete = false;
        errors.push(`${label}, Part ${partIndex + 1}: enter a valid declared value.`);
      } else total += value;
    });
    return {
      scheduleId: schedule.id,
      letter: partitionScheduleLetter(index),
      paise: complete ? total : null,
    };
  });
  if (totals.length < 2) errors.push('Partition requires at least two schedules.');
  if (data.schedules.length && data.schedules.every(isCashSchedule)) errors.push('Partition requires at least one property allotment.');
  if (errors.length)
    return {
      totals,
      excludedScheduleId: null,
      chargeableScheduleIds: [],
      chargeableDescription: '',
      chargeablePaise: null,
      errors,
    };
  // Strict comparison retains the earliest schedule when the highest values tie.
  const largest = totals.reduce((highest, current) =>
    current.paise! > highest.paise! ? current : highest,
  );
  const chargeable = totals.filter((total) => total.scheduleId !== largest.scheduleId);
  return {
    totals,
    excludedScheduleId: largest.scheduleId,
    chargeableScheduleIds: chargeable.map((total) => total.scheduleId),
    chargeableDescription: chargeable.map((total) => `“${total.letter}”`).join(' & '),
    chargeablePaise: chargeable.reduce((sum, total) => sum + total.paise!, 0n),
    errors,
  };
}
