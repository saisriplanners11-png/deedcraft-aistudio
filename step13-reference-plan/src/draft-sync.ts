import type { PlanDocument } from './types';

export const samePlan = (first: unknown, second: unknown) => JSON.stringify(first) === JSON.stringify(second);

function changedFields<T>(current: T, previous: T, next: T): T {
  if (samePlan(previous, next)) return current;
  const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
  if (!object(current) || !object(previous) || !object(next)) return next;
  const result: Record<string, unknown> = { ...current };
  for (const key of new Set([...Object.keys(previous), ...Object.keys(next)])) {
    if (!samePlan(previous[key], next[key])) result[key] = changedFields(current[key], previous[key], next[key]);
  }
  return result as T;
}

/** Import changed draft fields and keep edits made directly in the plan. */
export function syncPlanWithDeed(plan: PlanDocument, seed: PlanDocument): PlanDocument {
  const previous = plan.deedBaseline;
  if (previous && samePlan(previous, seed)) return plan;
  const updateParties = (side: 'executant' | 'claimant') => {
    if (!previous) return seed[side];
    const before = previous[side];
    const after = seed[side];
    const current = plan[side];
    if (samePlan(before, after)) return current;
    const byId = new Map(current.map(party => [party.draftRecordId, party]));
    const beforeById = new Map(before.map(party => [party.draftRecordId, party]));
    return [...after.flatMap(party => {
      const earlier = beforeById.get(party.draftRecordId);
      const edited = byId.get(party.draftRecordId);
      return edited && earlier ? [changedFields(edited, earlier, party)] : !earlier || !samePlan(earlier, party) ? [party] : [];
    }), ...current.filter(party => !party.draftRecordId)];
  };
  const { house: _house, houses: deedHouses, ...propertyFacts } = seed.property;
  const existingHouses = plan.property.houses?.length ? plan.property.houses : plan.property.house ? [plan.property.house] : [];
  const deedIds = new Set(seed.deedStructureIds || []);
  const previousDeedIds = new Set(plan.deedStructureIds || []);
  const houses = [
    ...(deedHouses || []).map(house => {
      const drawing = existingHouses.find(item => item.id === house.id);
      const before = previous?.property.houses?.find(item => item.id === house.id);
      return before && drawing ? changedFields(drawing, before, house) : { ...drawing, ...house, enabled: drawing?.enabled ?? house.enabled };
    }),
    ...existingHouses.filter(house => !house.id || (!deedIds.has(house.id) && !previousDeedIds.has(house.id))),
  ];
  const boundaries = { ...plan.boundaries };
  const dimensions = new Set(seed.deedDimensions || []);
  const previousDimensions = new Set(plan.deedDimensions || []);
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const dim = (side + 'Dim') as 'northDim' | 'southDim' | 'eastDim' | 'westDim';
    const boundary = (side + 'Boundary') as 'northBoundary' | 'southBoundary' | 'eastBoundary' | 'westBoundary';
    const field = 'dimension' + side[0].toUpperCase() + side.slice(1);
    if (!previous || previous.boundaries[boundary] !== seed.boundaries[boundary]) boundaries[boundary] = seed.boundaries[boundary];
    const deedDimension = seed.boundaries[dim];
    const wasLinked = previousDimensions.has(field);
    const isLinked = dimensions.has(field);
    const wasCleared = wasLinked && !deedDimension.raw.trim();
    if ((isLinked || wasCleared)
      && (!previous || !samePlan(previous.boundaries[dim], deedDimension) || isLinked !== wasLinked)) {
      boundaries[dim] = deedDimension;
    }
  }
  const property = previous ? changedFields(plan.property,
    { ...previous.property, house: undefined, houses: undefined },
    { ...propertyFacts, house: undefined, houses: undefined },
  ) : { ...plan.property, ...propertyFacts };
  return {
    ...plan,
    deedBaseline: seed,
    deedVariant: seed.deedVariant,
    deedParties: seed.deedParties,
    deedDimensions: seed.deedDimensions,
    deedStructureIds: seed.deedStructureIds,
    property: { ...property, houses, house: houses[0] },
    executant: updateParties('executant'),
    claimant: updateParties('claimant'),
    boundaries,
  };
}
