import { planDocumentFromDraft } from './plan-sketch-mapping';
import { partyRecords, scheduleRecords, ageFrom, type AppState } from './logic';
import { PROPERTY_DIRECTIONS } from './fields';
import { parseDimension } from './step13-reference-plan/src/utils/dimensionUtils';
import { guardianIds, isMinorParty, minorClaimantValues } from './minor-parties';
import { personalAddress } from './party-address';
import { isEntity } from './party-entities';
import type { DraftPlanParty, PartyDetails, PlanDocument } from './step13-reference-plan/src/types';


function draftParties(state: AppState): DraftPlanParty[] {
  const hasAuthority = !!(state.saleDocument === 'gpa' || state.saleDocument === 'agpa');
  const recordsFor = (side: 'executant' | 'claimant') => partyRecords(state, side).map((record, index): DraftPlanParty => {
    const id = index ? record.id : (side === 'executant' ? state.primaryExecutantId : state.primaryClaimantId) || 'primary';
    const prefix = side + '|';
    const people = state.partyPeopleByParty?.[prefix + id];
    return {
      id, side, role: record.values[side + 'PartyType'] || 'Individual',
      values: Object.fromEntries(Object.entries(record.values).filter(([key]) => key.startsWith(side) && key !== 'claimantGuardianIds')),
      ...(side === 'claimant' && isMinorParty(record.values, side) ? { guardianIds: guardianIds(record.values) } : {}),
      ...(side === 'executant' && hasAuthority ? { authorityRole: 'Principal' } : {}),
      ...(people ? { people: [...people.representatives, ...people.members].map(({ id, ...person }) => ({ id, values: person })) } : {}),
    };
  });
  const executants = recordsFor('executant');
  if (hasAuthority) {
    executants.push(...(state.saleAuthority?.attorneys || []).map(({ id, values, principalIds }): DraftPlanParty => ({
      id, side: 'attorney', role: 'Attorney', authorityRole: state.saleDocument === 'agpa' ? 'AGPA Holder' : 'GPA Holder',
      values, principalIds,
    })));
    const order = state.saleAuthority?.executantOrder || [];
    const position = (id: string) => order.includes(id) ? order.indexOf(id) : order.length;
    executants.sort((a, b) => position(a.id) - position(b.id));
  }
  return [...executants, ...recordsFor('claimant')];
}

function partyIdentity(values: Record<string, string>, prefix: string) {
  const v = (field: string) => values[prefix + field] || '';
  return {
    name: v('Name'), relation: v('Relation'), relativeName: v('RelativeName'),
    age: v('Age') || ageFrom(v('Dob')), occupation: v('Occupation'),
    address: personalAddress(values, prefix) || v('Address'),
  };
}

function planParty(party: DraftPlanParty, records: DraftPlanParty[]): PartyDetails {
  const { side, values, role } = party;
  const prefix = side === 'attorney' ? '' : side;
  if (role === 'Local Bodies') return {
    ...partyIdentity({}, prefix),
    name: values[prefix + 'LocalBodyName'] || '',
    address: values[prefix + 'LocalBodyPlace'] || '',
  };
  const identity = side === 'claimant' ? minorClaimantValues(values) : values;
  const result: PartyDetails = partyIdentity(identity, prefix);
  const entityType = { 'Bank': 'firm', 'Firm / LLP': 'firm', 'Society / Association': 'society', 'Society / Trust': 'society', 'Company': 'company', 'Others / HUF': 'others_huf' } as const;
  if (side !== 'attorney' && isEntity(values, side)) {
    result.partyType = entityType[role as keyof typeof entityType];
    result.name = values[side + 'EntityName'] || result.name;
    result.address = values[side + 'EntityAddress'] || result.address;
  } else if (side !== 'attorney' && isMinorParty(identity, side) && (!role.startsWith('Guardian') || values.claimantWardName)) {
    result.partyType = 'minor';
    const guardians = (party.guardianIds || []).flatMap(id => records.filter(p => p.side === 'claimant' && p.id === id && p.role.startsWith('Guardian')))
      .map(p => ({ ...partyIdentity(p.values, 'claimant'), capacity: p.values.claimantGuardianRelationship }));
    if (!guardians.length && (values[prefix + 'GuardianName'] || values.claimantWardName)) {
      guardians.push({ ...partyIdentity(values, values.claimantWardName ? prefix : prefix + 'Guardian'), capacity: values[prefix + 'GuardianRelationship'] });
    }
    const [first, ...additional] = guardians;
    if (first) Object.assign(result, {
      representativeType: first.capacity, representativeName: first.name, representativeRelation: first.relation,
      representativeRelativeName: first.relativeName, representativeAge: first.age, representativeAddress: first.address,
      representativeOccupation: first.occupation, additionalGuardians: additional,
    });
  } else if (side === 'attorney') {
    Object.assign(result, { partyType: 'attorney', name: '', relativeName: '', representativeName: result.name,
      representativeRelation: result.relation, representativeRelativeName: result.relativeName,
      representativeAge: result.age, representativeAddress: result.address, representativeOccupation: result.occupation });
    result.additionalPrincipals = (party.principalIds || []).flatMap(id => records.filter(p => p.side === 'executant' && p.id === id))
      .map(p => partyIdentity(p.values, 'executant'));
  } else if (party.authorityRole) result.partyType = 'principal';
  else if (role.startsWith('Guardian')) result.partyType = 'guardian';
  else result.partyType = ({ 'Confirming Party': 'confirming_party', 'Consenting Party': 'consenting_party', 'Legal Heir': 'legal_heir' } as const)[role as 'Confirming Party' | 'Consenting Party' | 'Legal Heir'] || 'individual';
  result.draftRecordId = side + '|' + party.id;
  return result;
}


function buildPlanSeed(state: AppState, scheduleId: string): PlanDocument {
  const base = planDocumentFromDraft(state, scheduleId);
  const schedule = scheduleRecords(state).find(record => record.id === scheduleId);
  const deedParties = draftParties(state);
  const values = schedule?.values || {};
  const houses = (schedule?.structureDetails?.rows || [])
    .filter(row => row.structureType || row.builtUpAreaSqFt)
    .map((row, index) => ({
      id: row.id, name: row.floorNo || `Structure ${index + 1}`, enabled: true,
      structureType: row.structureType === 'Other / Custom Structure' ? row.customStructureType || '' : row.structureType || '',
      roofType: schedule?.values.roofMaterial || '',
      plinthAreaSqFt: row.builtUpAreaSqFt && Number.isFinite(Number(row.builtUpAreaSqFt)) ? Number(row.builtUpAreaSqFt) : '' as const,
    }));
  return {
    ...base,
    id: `guided-plan-${scheduleId}`, title: 'PLAN FOR REGISTRATION',
    // Stable metadata prevents a read-only parent render from becoming a new plan.
    createdAt: '', updatedAt: '',
    property: { ...base.property, propertyType: base.property.propertyType === 'Plot' ? 'Open Plot' : base.property.propertyType,
      areaSqMtrs: values.extentSqMeters && Number.isFinite(Number(values.extentSqMeters)) ? Number(values.extentSqMeters) : base.property.areaSqMtrs,
      locationTemplateType: values.bearingHNo && values.plotNo ? 'bearing_and_plot' : values.nearAdjacent === 'Adjacent' && values.nearHNo ? 'adjacent_hno' : base.property.locationTemplateType,
      house: houses[0], houses },
    deedVariant: state.draft || state.deedType,
    deedParties,
    deedStructureIds: houses.map(house => house.id),
    executant: deedParties.filter(party => party.side !== 'claimant').map(party => planParty(party, deedParties)),
    claimant: deedParties.filter(party => party.side === 'claimant').map(party => planParty(party, deedParties)),
  };
}

export function isGuidedPlan(value: any): value is PlanDocument {
  return !!value && typeof value.id === 'string' && typeof value.title === 'string'
    && !!value.property && typeof value.property.surveyNo === 'string'
    && !!value.boundaries && ['northDim', 'southDim', 'eastDim', 'westDim'].every(key =>
      value.boundaries[key] && typeof value.boundaries[key].raw === 'string' && Number.isFinite(value.boundaries[key].normalized))
    && Array.isArray(value.executant) && Array.isArray(value.claimant) && !!value.witnesses;
}

export function guidedPlanFromDraft(state: AppState, scheduleId: string, enteredDimensions?: readonly string[]): PlanDocument {
  const plan = buildPlanSeed(state, scheduleId);
  const schedule = scheduleRecords(state).find(record => record.id === scheduleId);
  if (schedule) {
    for (const side of PROPERTY_DIRECTIONS) {
      const direction = side.toLowerCase() as Lowercase<typeof side>;
      plan.boundaries[`${direction}Dim`] = parseDimension(schedule.values['dimension' + side] || '');
    }
  }
  plan.deedDimensions = enteredDimensions ? [...enteredDimensions] : PROPERTY_DIRECTIONS.map(side => 'dimension' + side).filter(key => !!schedule?.values[key]);
  return plan;
}
