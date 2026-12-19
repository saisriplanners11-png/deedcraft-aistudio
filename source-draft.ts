import { saleGroupTotals, paiseText } from './sale-grouped';
import type { ReleaseData } from './release';
import type { PartitionData } from './partition';
import { synchronizePartition } from './partition-draft';
import { orderedEnclosureIds } from './enclosure-records';
import { acreGuntasToSqYards } from './land-area';
import { titleAmendmentKind } from './title-amendments';
import { CURRENT_WORKFLOW_VERSION, normalizeWorkflowStep } from './workflow-steps';
import { houseStructureTotal, isHouseCategory, STRUCTURE_VALUATION_OVERRIDE } from './house-valuation';
import { PARTY_CAPACITY_OPTIONS, localAuthorityName } from './fields';
import { isEntity } from './party-entities';
import { newPartyRepresentative, partyKey, personField, type PartyPeople, type PartyPeopleIds, ALL_FIELDS, EMPTY_FORM, HOUSE_PTIN_PAIR_CATEGORIES, newStructureDetails, type StructureDetails } from './fields';
import { housePtinPairsForSources, parsePropertyHousePtinPairs, propertyHousePtinOutput, mergePropertyHousePtinPairValues } from './property-house-ptin';
import { ageFrom, initialState, todayISO, uppercasePartyIdentity, withDerived, type AppState, type ValueRecord, type VendeeSharesBySchedule } from './logic';
import type { PlanDrawing } from './registration-plan';
import { newPayment, paymentPatchError, type Payment } from './payments';
import { formatDeedPartyName } from './place-names';
import { definitionFor, instrumentIdForLegacyType, type InstrumentId } from './instruments';
import type { TemplateFieldCandidate, TemplateFieldValues } from './template-fields';
import { isWrittenMobile } from './identity-contact';

export const EXTRACTION_VERSION = 'evidence-v14-sale-history';
export type Role = 'property' | 'executant' | 'claimant' | 'payment' | 'link' | 'unassigned' | 'party-person';
export type Candidate = {
  id: string; field: string; value: string; role: Role; record: string;
  quote: string; page: number; region: string; handwritten: boolean;
  writtenContact?: true;
  status: 'accepted' | 'uncertain'; historical: boolean;
};
export type SourcePlan = { record: string; drawing: PlanDrawing; linked: boolean; page: number };
export type SourceResult = {
  candidates: Candidate[]; plans: SourcePlan[]; notes: string[];
  /** Browser-side timings make slow source pages visible without logging evidence. */
  timing?: { totalMs: number; pagesMs: Record<string, number> };
};
export type Source = {
  id: string; revision: number; name: string; hash: string; status: 'queued' | 'reading' | 'done' | 'error';
  /** Extraction scope, retained so section uploads can be displayed and filtered correctly. */
  profile?: string;
  /**
   * `fromRecord` scopes the assignment to the one AI-provided record identifier
   * the user actually confirmed (e.g. one person's name on a page that shows
   * several). Omitted, it applies to every unassigned candidate in the source —
   * correct for the common single-person document, but a composite scan with
   * several unassigned people needs one assignment per person, made one at a
   * time; assigning a second person from the same source replaces the first.
   */
  assignment?: { role: Role; record: string; fromRecord?: string; /** Property schedule this source bundle may populate. */ propertyRecord?: string };
  result?: SourceResult; error?: string; durationMs?: number;
  templateCandidates?: TemplateFieldCandidate[];
  templateParent?: { id: string; revision: number };
};
import { saleDocumentForVariant, type SaleAuthority } from './sale-options';

export type Draft = {
  /** Distinguishes the added plan step from legacy removed plan-step IDs. */
  workflowVersion?: 2 | 3 | typeof CURRENT_WORKFLOW_VERSION;
  /** Optional lookup metadata; canonical names remain in the existing property fields. */
  saleAuthority?: SaleAuthority;
  gpaExecutantsReplaced?: boolean;
  id: string; revision: number; sources: Source[];
  manual: Record<string, string>; choices: Record<string, string>;
  step: number; manualEdits: number;
  /** Explicitly created blank schedules, in addition to Property 1. */
  propertyIds: string[];
  recordOrder?: Record<string, string[]>;
  /** The schedule currently receiving its own Step 2 document bundle. */
  activePropertyId: string;
  /** Link/supporting-document cards remain in the property bundle that created them. */
  linkPropertyRecords: Record<string, string>;
  /** Explicit user-entered Annexure I-A rows, isolated per property schedule. */
  structureDetailsBySchedule: Record<string, StructureDetails>;
  /** Optional for drafts saved before vendee allocations were introduced. */
  vendeeSharesBySchedule?: VendeeSharesBySchedule;
  vendorSharesBySchedule?: VendeeSharesBySchedule;
  releaseData?: ReleaseData;
  partitionData?: PartitionData;
  saleFlow?: 'v16' | 'grouped';
  saleGroups?: import('./sale-grouped').SaleGroup[];
  saleSharedTitleIds?: Record<string, string>;
  partyPeople?: Record<string, PartyPeopleIds>;
  /** Instrument identity is part of the draft snapshot and cannot be inferred from its fields. */
  instrumentId: InstrumentId;
  variantId: string;
  definitionVersion: string;
  templateFieldValues?: TemplateFieldValues;
  templateFieldReviews?: Record<string, 'accepted' | 'rejected'>;
};
const draftId = () => globalThis.crypto?.randomUUID?.() || `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const newDraft = (): Draft => ({ workflowVersion: CURRENT_WORKFLOW_VERSION, id: draftId(), revision: 0, sources: [], manual: {}, choices: {}, step: 0, manualEdits: 0, propertyIds: [], activePropertyId: 'primary', linkPropertyRecords: {}, structureDetailsBySchedule: {}, vendeeSharesBySchedule: {}, vendorSharesBySchedule: {}, instrumentId: 'sale', variantId: definitionFor('sale').variants[0].id, definitionVersion: definitionFor('sale').version });
export type Action =
  | { type: 'sale-flow'; value: 'v16' | 'grouped' }
  | { type: 'sale-groups'; value: import('./sale-grouped').SaleGroup[] }
  | { type: 'sale-shared-title'; propertyId: string; recordId: string }
  | { type: 'partition-data'; value: PartitionData }
  | { type: 'partition-select-schedule'; id: string }
  | { type: 'partition-move-part'; direction: -1 | 1 }
  | { type: 'partition-copy-title'; sourceRecordId: string; targetPartId: string }
  | { type: 'add-party'; role: 'executant' | 'claimant'; record: string }
  | { type: 'sale-authority'; value: SaleAuthority }
  | { type: 'template-field-clear'; fieldId: string; recordId: string }
  | { type: 'template-field'; fieldId: string; recordId: string; value: string }
  | { type: 'template-review'; candidateKey: string; decision: 'accepted' | 'rejected' }
  | { type: 'reset' }
  | { type: 'load'; draft: Draft }
  | { type: 'step'; step: number }
  | { type: 'add'; source: Source }
  | { type: 'replace'; id: string; name: string }
  | { type: 'remove'; id: string }
  | { type: 'unassign'; id: string }
  | { type: 'assign'; id: string; role: Role; record: string; fromRecord?: string }
  | { type: 'add-property'; id: string }
  | { type: 'active-property'; id: string }
  | { type: 'link-property'; record: string; propertyId: string }
  | { type: 'record-order'; scope: string; ids: string[] }
  | { type: 'structure-details'; propertyId: string; value: StructureDetails }
  | { type: 'vendee-share'; scheduleId: string; claimantId: string; value: string }
  | { type: 'vendor-share'; scheduleId: string; executantId: string; value: string }
  | { type: 'add-person'; side: 'executant' | 'claimant'; record: string; id: string; kind: 'representativeIds' | 'memberIds' }
  | { type: 'remove-person'; side: 'executant' | 'claimant'; record: string; id: string }
  | { type: 'remove-party'; role: 'executant' | 'claimant'; record: string }
  | { type: 'remove-record'; role: 'property' | 'link' | 'payment'; record: string }
  | { type: 'instrument'; instrumentId: InstrumentId; variantId?: string }
  | { type: 'manual'; key: string; value: string }
  | { type: 'choose'; key: string; candidateId: string }
  | { type: 'job'; draftId: string; sourceId: string; sourceRevision: number; patch: Partial<Source> };

export function draftReducer(draft: Draft, action: Action): Draft {
  if (draft.instrumentId === 'partition' && action.type === 'remove-party' && action.role === 'executant' && (draft.partitionData?.schedules.length || 0) <= 2) return draft;
  if (action.type === 'reset') return newDraft();
  // Saved plan positions reopen in the remaining plan workspace.
  if (action.type === 'load') {
    const step = normalizeWorkflowStep(action.draft.instrumentId, action.draft.step);
    const loaded = migratePartyPeople(step === action.draft.step && action.draft.workflowVersion === CURRENT_WORKFLOW_VERSION
      ? action.draft : { ...action.draft, step, workflowVersion: CURRENT_WORKFLOW_VERSION });
    return loaded.instrumentId === 'partition' && !loaded.partitionData ? synchronizePartition(loaded, action, loaded.activePropertyId,
      [...new Set(Object.keys(resolveDraft(loaded).values).filter(key => key.startsWith('executant|')).map(key => key.split('|')[1]))]) : loaded;
  }
  if (action.type === 'step') return { ...draft, step: normalizeWorkflowStep(draft.instrumentId, action.step) };
  let next = draft;
  if (action.type === 'sale-flow') next = { ...draft, saleFlow: action.value };
  if (action.type === 'sale-groups') next = { ...draft, saleGroups: action.value };
  if (action.type === 'sale-shared-title') next = { ...draft, saleSharedTitleIds: { ...draft.saleSharedTitleIds, [action.propertyId]: action.recordId } };
  if (action.type === 'partition-copy-title' && draft.instrumentId === 'partition') {
    if (!draft.partitionData?.schedules.some(schedule => schedule.partIds.includes(action.targetPartId))) return draft;
    const prefix = `link|${action.sourceRecordId}|`;
    const values = Object.entries(resolveDraft(draft).values).filter(([key]) => key.startsWith(prefix));
    if (!values.length) return draft;
    const id = crypto.randomUUID();
    next = { ...draft, manual: { ...draft.manual, ...Object.fromEntries(values.map(([key, value]) => [`link|${id}|${key.slice(prefix.length)}`, value])) }, linkPropertyRecords: { ...draft.linkPropertyRecords, [id]: action.targetPartId } };
  }
  // Register an untouched card without creating a manual Name override that blocks ID extraction.
  if (action.type === 'add-party') {
    const key = fieldKey(action.role, action.record, action.role + 'PartyType');
    const value = resolveDraft(draft).values[key] || 'Individual';
    next = { ...draft, manual: { ...draft.manual, [key]: value } };
  }
  if (action.type === 'sale-authority') next = { ...draft, saleAuthority: action.value };
  if (action.type === 'template-field-clear') {
    const values = { ...draft.templateFieldValues?.[action.fieldId] };
    delete values[action.recordId];
    next = { ...draft, templateFieldValues: { ...draft.templateFieldValues, [action.fieldId]: values }, manualEdits: draft.manualEdits + 1 };
  }
  if (action.type === 'template-field') next = { ...draft, templateFieldValues: { ...draft.templateFieldValues, [action.fieldId]: { ...draft.templateFieldValues?.[action.fieldId], [action.recordId]: action.value } }, manualEdits: draft.manualEdits + 1 };
  if (action.type === 'template-review') next = { ...draft, templateFieldReviews: { ...draft.templateFieldReviews, [action.candidateKey]: action.decision } };
  if (action.type === 'add') next = { ...draft, sources: [...draft.sources, action.source] };
  if (action.type === 'remove') next = { ...draft, sources: draft.sources.filter(s => s.id !== action.id) };
  if (action.type === 'replace') next = { ...draft, sources: draft.sources.map(s => s.id === action.id ? { id: s.id, name: action.name, revision: s.revision + 1, hash: '', status: 'queued', assignment: s.assignment, profile: s.profile } : s) };
  if (action.type === 'unassign') next = { ...draft, sources: draft.sources.map(s => s.id === action.id ? { ...s, assignment: undefined } : s) };
  if (action.type === 'assign') next = { ...draft, sources: draft.sources.map(s => s.id === action.id ? { ...s, assignment: { role: action.role, record: action.record, fromRecord: action.fromRecord } } : s) };
  if (action.type === 'add-property') next = { ...draft, propertyIds: draft.propertyIds.includes(action.id) || action.id === 'primary' ? draft.propertyIds : [...draft.propertyIds, action.id], activePropertyId: action.id };
  if (action.type === 'active-property') next = { ...draft, activePropertyId: action.id };
  if (action.type === 'link-property') next = { ...draft, linkPropertyRecords: { ...draft.linkPropertyRecords, [action.record]: action.propertyId } };
  if (action.type === 'record-order') next = { ...draft, recordOrder: { ...draft.recordOrder, [action.scope]: action.ids } };
  if (action.type === 'structure-details') next = { ...draft, structureDetailsBySchedule: { ...draft.structureDetailsBySchedule, [action.propertyId]: action.value } };
  if (action.type === 'vendee-share') next = { ...draft, vendeeSharesBySchedule: {
    ...(draft.vendeeSharesBySchedule || {}),
    [action.scheduleId]: { ...(draft.vendeeSharesBySchedule?.[action.scheduleId] || {}), [action.claimantId]: action.value },
  } };
  if (action.type === 'vendor-share') next = { ...draft, vendorSharesBySchedule: {
    ...(draft.vendorSharesBySchedule || {}),
    [action.scheduleId]: { ...(draft.vendorSharesBySchedule?.[action.scheduleId] || {}), [action.executantId]: action.value },
  } };
  if (action.type === 'add-person') {
    const key = partyKey(action.side, action.record);
    const people = draft.partyPeople?.[key] || { representativeIds: [], memberIds: [] };
    next = { ...draft, partyPeople: { ...draft.partyPeople, [key]: { ...people, [action.kind]: [...new Set([...people[action.kind], action.id])] } } };
  }
  if (action.type === 'remove-person') next = removePerson(draft, action.side, action.record, action.id);
  if (action.type === 'remove-record') {
    next = removeRecord(draft, action.role, action.record);
    if (action.role === 'property') {
      const links = new Set(Object.entries(draft.linkPropertyRecords).filter(([, id]) => id === action.record).map(([id]) => id));
      for (const source of draft.sources) if (source.assignment?.role === 'link' && (source.assignment.propertyRecord || 'primary') === action.record) links.add(source.assignment.record);
      for (const record of links) next = removeRecord(next, 'link', record);
      const omit = <T,>(values: Record<string, T> = {}) => Object.fromEntries(Object.entries(values).filter(([id]) => id !== action.record));
      next = { ...next, propertyIds: next.propertyIds.filter(id => id !== action.record), activePropertyId: next.activePropertyId === action.record ? 'primary' : next.activePropertyId,
        linkPropertyRecords: Object.fromEntries(Object.entries(next.linkPropertyRecords).filter(([, id]) => id !== action.record)),
        releaseData: next.releaseData ? { ...next.releaseData, releasedBySchedule: omit(next.releaseData.releasedBySchedule), allocatedBySchedule: omit(next.releaseData.allocatedBySchedule) } : undefined, structureDetailsBySchedule: omit(next.structureDetailsBySchedule), vendeeSharesBySchedule: omit(next.vendeeSharesBySchedule), vendorSharesBySchedule: omit(next.vendorSharesBySchedule) };
    }
  }
  if (action.type === 'remove-party') {
    if (draft.instrumentId === 'partition') {
      const schedule = draft.partitionData?.schedules.find(item => item.partitionerId === action.record);
      for (const id of schedule?.partIds || []) draft = draftReducer(draft, { type: 'remove-record', role: 'property', record: id });
    }
    const cleared = removeRecord(draft, action.role, action.record);
    const prefix = `${action.role}|${action.record}|`;
    const manual = Object.fromEntries(Object.entries(draft.manual).filter(([key]) => !key.startsWith(prefix)));
    const choices = Object.fromEntries(Object.entries(draft.choices).filter(([key]) => !key.startsWith(prefix)));
    const shares = Object.fromEntries(Object.entries(draft.vendeeSharesBySchedule || {}).map(([scheduleId, parties]) => {
      const nextParties = { ...parties };
      if (action.role === 'claimant') delete nextParties[action.record];
      return [scheduleId, nextParties];
    }));
    const vendorShares = Object.fromEntries(Object.entries(draft.vendorSharesBySchedule || {}).map(([scheduleId, parties]) => {
      const nextParties = { ...parties };
      if (action.role === 'executant') delete nextParties[action.record];
      return [scheduleId, nextParties];
    }));
    const people = draft.partyPeople?.[partyKey(action.role, action.record)];
    const ids = [...(people?.representativeIds || []), ...(people?.memberIds || [])];
    const partyPeople = { ...draft.partyPeople }; delete partyPeople[partyKey(action.role, action.record)];
    for (const id of ids) for (const key of Object.keys(manual)) if (key.startsWith('party-person|' + id + '|')) delete manual[key];
    for (const id of ids) for (const key of Object.keys(choices)) if (key.startsWith('party-person|' + id + '|')) delete choices[key];
    const releaseData = draft.releaseData ? { ...draft.releaseData,
      relationships: draft.releaseData.relationships?.filter(r => action.role === 'executant' ? r.releasorId !== action.record : r.releaseeId !== action.record),
      releasedBySchedule: Object.fromEntries(Object.entries(draft.releaseData.releasedBySchedule || {}).map(([id, values]) => [id, Object.fromEntries(Object.entries(values).filter(([key]) => action.role !== 'executant' || key !== action.record))])),
      allocatedBySchedule: Object.fromEntries(Object.entries(draft.releaseData.allocatedBySchedule || {}).map(([id, values]) => [id, Object.fromEntries(Object.entries(values).filter(([key]) => action.role !== 'claimant' || key !== action.record))])),
    } : undefined;
    next = { ...cleared, releaseData, partyPeople, manual, choices, vendeeSharesBySchedule: shares, vendorSharesBySchedule: vendorShares,
      templateFieldValues: Object.fromEntries(Object.entries(draft.templateFieldValues || {}).map(([id, values]) => [id, Object.fromEntries(Object.entries(values).filter(([key]) => key !== `${action.role}:${action.record}`))])),
      sources: cleared.sources.filter(source => !(source.assignment?.role === 'party-person' && ids.includes(source.assignment.record))),
      saleAuthority: draft.saleAuthority ? { ...draft.saleAuthority, attorneys: draft.saleAuthority.attorneys.map(attorney => ({ ...attorney, principalIds: action.role === 'executant' ? attorney.principalIds.filter(id => id !== action.record) : attorney.principalIds })) } : undefined };
  }
  if (action.type === 'instrument') {
    const definition = definitionFor(action.instrumentId);
    next = { ...draft, instrumentId: action.instrumentId, variantId: action.variantId || definition.variants[0].id, definitionVersion: definition.version };
  }
  if (action.type === 'manual') next = { ...draft, manual: { ...draft.manual, [action.key]: action.value }, manualEdits: draft.manualEdits + 1 };
  if (action.type === 'choose') {
    const manual = { ...draft.manual }; delete manual[action.key];
    next = { ...draft, manual, choices: { ...draft.choices, [action.key]: action.candidateId } };
  }
  if (action.type === 'job') {
    if (action.draftId !== draft.id || !draft.sources.some(s => s.id === action.sourceId && s.revision === action.sourceRevision)) return draft;
    next = { ...draft, sources: draft.sources.map(s => s.id === action.sourceId ? { ...s, ...action.patch, id: s.id, revision: s.revision } : s) };
    const original = next.sources.find(source => source.id === action.sourceId);
    const result = action.patch.result;
    if (result?.candidates.length && original?.assignment
      && /^(?:party:|guardian:|party-person$)/.test(original.profile || '')) {
      const { role, record } = original.assignment;
      const resolved = resolveDraft(draft).values;
      const mismatch = result.candidates.some(candidate => {
        if (candidate.role !== role || !/(?:Aadhaar|Pan|Dob|(?<!Relative|Relation)Name)$/.test(candidate.field)) return false;
        const previous = resolved[fieldKey(role, record, candidate.field)];
        return !!previous && exact(previous).replace(/[ -]/g, '') !== exact(candidate.value).replace(/[ -]/g, '');
      });
      if (mismatch) {
        const checked = { ...result, candidates: [], notes: [...result.notes, 'The upload conflicts with the identity in this record. Check the document before entering its details.'] };
        next = { ...next, sources: next.sources.map(source => source === original ? { ...source, result: checked } : source) };
      }
    }
    if (result && original?.assignment?.role === 'payment' && original.profile?.startsWith('payment:')) {
      const record = original.assignment.record;
      const mode = resolveDraft(draft).values[fieldKey('payment', record, 'mode')];
      let rejectedField: string | undefined;
      let note: string | undefined;
      if (mode && original.profile !== 'payment:' + mode) {
        note = 'The payment method changed while reading. Upload proof for the selected method.';
      } else if (result.candidates.some(candidate => candidate.field === 'amount') && !(fieldKey('payment', record, 'amount') in draft.manual)) {
        const projected = appStateFor(next);
        const error = paymentPatchError(projected.payments, record, {}, projected.form.consid);
        if (error) { rejectedField = 'amount'; note = error; }
      }
      if (note) {
        const checked = { ...result, candidates: result.candidates.filter(candidate => rejectedField && candidate.field !== rejectedField), notes: [...result.notes, note] };
        next = { ...next, sources: next.sources.map(source => source === original ? { ...source, result: checked } : source) };
      }
    }
  }
  if (next.instrumentId === 'partition') next = synchronizePartition(next, action, draft.activePropertyId,
    action.type === 'job' || action.type === 'assign'
      ? [...new Set(Object.keys(resolveDraft(next).values).filter(key => key.startsWith('executant|')).map(key => key.split('|')[1]))]
      : undefined);
  if (next !== draft) next = { ...next, step: normalizeWorkflowStep(next.instrumentId, next.step) };
  return next === draft ? draft : { ...next, revision: draft.revision + 1 };
}

export const fieldKey = (role: Role, record: string, field: string) => `${role}|${record}|${field}`;
/** Remove both manual data and the underlying readings so deleted cards stay deleted. */
function removeRecord(draft: Draft, role: Role, record: string): Draft {
  const prefix = `${role}|${record}|`;
  const resolved = resolveDraft(draft);
  const readings = new Set(Object.entries(resolved.groups)
    .filter(([key]) => key.startsWith(prefix)).flatMap(([, items]) => items.map(item => item.id)));
  return { ...draft,
    manual: Object.fromEntries(Object.entries(draft.manual).filter(([key]) => !key.startsWith(prefix))),
    choices: Object.fromEntries(Object.entries(draft.choices).filter(([key]) => !key.startsWith(prefix))),
    templateFieldValues: Object.fromEntries(Object.entries(draft.templateFieldValues || {}).map(([id, values]) => [id, Object.fromEntries(Object.entries(values).filter(([key]) => key !== `${role}:${record}`))])),
    sources: draft.sources.filter(source => source.assignment?.role !== role || source.assignment.record !== record).map(source => source.result ? { ...source, result: { ...source.result,
      candidates: source.result.candidates.filter(candidate => !readings.has(`${source.id}:${source.revision}:${candidate.id}`)),
      plans: source.result.plans.filter(plan => role !== 'property' || plan.record !== record),
    } } : source),
  };
}
export type Evidence = Candidate & { sourceId: string; sourceName: string; sourceRevision: number };
const exact = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
/** Facts that describe a moment in time, not an identity — never trusted from a historical read. */
const CURRENT_STATE_ONLY = /Age$|Mobile$|Occupation$|^consid$|^executionDate$|^stampValue$/;

/** A projection, never an incremental merge: deleting evidence deletes its values. */
export function resolveDraft(draft: Draft) {
  const groups: Record<string, Evidence[]> = {};
  const unassigned: Evidence[] = [];
  const all: Evidence[] = [];
  // Only the dedicated Step 2 read may project the uploaded instrument's
  // original roles. Mixed/general uploads keep the existing historical guard.
  const linkSourceIds = new Set(
    draft.sources.filter(s => (s.result?.candidates || []).some(c => c.role === 'link')).map(s => s.id)
  );
  for (const source of draft.sources) {
    const readings = source.result?.candidates || [];
    const isLinkParty = (c: Candidate) => source.profile === 'phase1:linkDoc' && source.assignment?.role === 'link'
      && c.id.startsWith('link-party:') && (c.role === 'executant' || c.role === 'claimant')
      && c.field.startsWith(c.role) && !c.historical && c.status === 'accepted';
    const namedParties = new Set(readings.filter(c => isLinkParty(c) && [c.role + 'Name', c.role + 'EntityName'].includes(c.field))
      .map(c => JSON.stringify([c.role, c.record])));
    for (const candidate of readings) {
      if (candidate.status !== 'accepted') continue;
      const c: Evidence = { ...candidate, sourceId: source.id, sourceName: source.name, sourceRevision: source.revision, id: `${source.id}:${source.revision}:${candidate.id}` };
      if (isLinkParty(candidate)) {
        if (!namedParties.has(JSON.stringify([candidate.role, candidate.record]))) continue;
        if (candidate.role === 'executant' && draft.instrumentId !== 'reconveyance') continue;
        c.role = candidate.role === 'claimant' ? 'executant' : 'claimant';
        c.field = c.role + candidate.field.slice(candidate.role.length);
        c.record = 'link-party:' + encodeURIComponent(JSON.stringify([source.assignment!.record, candidate.role, candidate.record]));
        if (CURRENT_STATE_ONLY.test(c.field)) c.historical = true;
      } else if (linkSourceIds.has(source.id)) {
        if (c.role === 'executant' || c.role === 'claimant') {
          c.role = 'unassigned';
          c.field = c.field.replace(/^(executant|claimant)/, 'party');
        }
        // The link deed's own age/mobile/occupation and its own consideration,
        // stamp value and execution date describe THAT transaction, not
        // today's — even once a drafter confirms its buyer as today's seller,
        // those specific facts must still be re-supplied from a current source.
        if (CURRENT_STATE_ONLY.test(c.field)) c.historical = true;
      }
      if (
        (c.role === 'unassigned' || c.role === source.assignment?.role) && source.assignment &&
        (!source.assignment.fromRecord || source.assignment.fromRecord === candidate.record)
      ) {
        c.role = source.assignment.role; c.record = source.assignment.record;
        c.field = c.field.replace(/^party/, c.role);
      }
      if (draft.gpaExecutantsReplaced && c.role === 'executant') continue;
      all.push(c);
    }
  }
  const aliases = new Map<string, string>();
  const local = new Map<string, Evidence[]>();
  for (const c of all) { const key = `${c.sourceId}|${c.role}|${c.record}`; local.set(key, [...(local.get(key) || []), c]); }
  for (const [key, items] of local) {
    const first = items[0]; const source = draft.sources.find(s => s.id === first.sourceId)!;
    if ((first.role === 'executant' || first.role === 'claimant') && first.record.startsWith('link-party:') && first.id.includes(':link-party:')) {
      aliases.set(key, first.record); continue;
    }
    if (source.assignment?.role === 'link' && first.role === 'property' && first.record === 'primary') {
      aliases.set(key, source.assignment.propertyRecord || 'primary'); continue;
    }
    if (source.assignment && first.role === source.assignment.role) { aliases.set(key, source.assignment.record); continue; }
    const value = (field: string) => items.find(c => c.field === field)?.value;
    let identity = '';
    if (first.role === 'executant' || first.role === 'claimant') identity = value(first.role + 'Name') || (first.record !== 'primary' ? first.record : '');
    if (first.role === 'property') identity = value('plotNo') ? `Plot ${value('plotNo')}${value('surveyNo') ? ' · Survey ' + value('surveyNo') : ''}` : value('bearingHNo') ? `House ${value('bearingHNo')}` : first.record !== 'primary' ? first.record : '';
    if (first.role === 'link') identity = value('linkDocNo') || (first.record !== 'primary' ? first.record : `link-${source.hash || source.id}`);
    if (first.role === 'payment') identity = value('refNo') || (first.record !== 'primary' ? first.record : `payment-${source.hash || source.id}`);
    if (identity) aliases.set(key, identity.trim().toLowerCase().replace(/\s+/g, ' '));
  }
  for (const [key, items] of local) {
    const role = items[0].role;
    if (!aliases.has(key) && role !== 'unassigned') {
      const identities = [...new Set([...local].filter(([, v]) => v[0].role === role).map(([k]) => aliases.get(k)).filter(Boolean))];
      if (identities.length <= 1) aliases.set(key, identities[0] || 'primary');
    }
    for (const c of items) {
      if (['consid','executionDate','stampValue','stampPaperMargin'].includes(c.field)) { c.role = 'property'; c.record = 'transaction'; }
      else if (role === 'unassigned' || !aliases.has(key)) { unassigned.push(c); continue; }
      else c.record = aliases.get(key)!;
      const field = fieldKey(c.role, c.record, c.field);
      (groups[field] ??= []).push(c);
    }
  }
  const values: Record<string, string> = {};
  const evidence: Record<string, Evidence[]> = {};
  const conflicts: Record<string, Evidence[]> = {};
  for (const [key, candidates] of Object.entries(groups)) {
    const field = key.split('|')[2];
    // Historical mutable facts may support title, but must not become current facts.
    const usable = candidates.filter(c => !c.historical || (c.field !== 'mortgageAmount' && !CURRENT_STATE_ONLY.test(c.field)));
    if (!usable.length) continue;
    if (field === 'housePtinPairs') {
      const mergedPairs = mergePropertyHousePtinPairValues(usable.map(candidate => candidate.value));
      if (mergedPairs !== null) {
        values[key] = mergedPairs;
        evidence[key] = usable;
        continue;
      }
    }
    const selected = usable.find(c => c.id === draft.choices[key]);
    if (selected) { values[key] = uppercasePartyIdentity(field, selected.value); evidence[key] = [selected]; continue; }
    const written = usable.filter(isWrittenMobile);
    const readings = written.length ? written : usable;
    const byValue = new Map<string, Evidence[]>();
    for (const c of readings) {
      const k = exact(c.value);
      const bucket = byValue.get(k);
      if (bucket) bucket.push(c); else byValue.set(k, [c]);
    }
    if (byValue.size === 1) { values[key] = uppercasePartyIdentity(field, readings[0].value); evidence[key] = readings; continue; }
    if (written.length) { values[key] = ''; conflicts[key] = usable; continue; }
    // A single document read across several pages/regions rarely reproduces a
    // value byte-for-byte (a full name vs. an abbreviated signature, "Business"
    // vs. "BUSINESS"). Requiring unanimous agreement blanked the field on any
    // one dissenting read; a clear plurality is trusted instead, and only a
    // genuine split (no value with more support than every other) is surfaced.
    const ranked = [...byValue.values()].sort((a, b) => b.length - a.length);
    const winner = ranked[0];
    const runnerUp = ranked[1];
    if (winner.length > usable.length / 2 && winner.length > (runnerUp?.length ?? 0)) {
      values[key] = uppercasePartyIdentity(field, winner[0].value); evidence[key] = winner;
    } else { values[key] = ''; conflicts[key] = usable; }
  }
  for (const [key, value] of Object.entries(draft.manual)) {
    values[key] = uppercasePartyIdentity(key.split('|')[2], value, true);
    if (key.split('|')[2] !== 'housePtinPairs' && groups[key]?.some(c => exact(c.value) !== exact(value))) conflicts[key] = groups[key];
  }
  for (const key of Object.keys(values)) if (key.endsWith('|localAuthorityType')) values[key] = localAuthorityName(values[key]);
  for (const [key, value] of Object.entries(values)) if (key.startsWith('property|') && key.endsWith('|extentSqYards')) {
    const yards = Number(value.replace(/,/g, ''));
    if (value && Number.isFinite(yards) && yards > 0 && (!(key in conflicts) || key in draft.manual)) {
      const metersKey = key.replace(/extentSqYards$/, 'extentSqMeters');
      values[metersKey] = String(Math.round(yards * 0.836127 * 100) / 100);
      delete conflicts[metersKey]; // Evidence remains available; this is a computed value.
    }
  }
  // RecordFieldGroup renders resolveDraft() directly, before appStateFor()
  // applies form derivations. Put the current Aadhaar-DOB age calculation here as well
  // so the Executant and Claimant inputs fill immediately after upload.
  for (const side of ['executant', 'claimant'] as const) {
    const dobSuffix = `|${side}Dob`;
    for (const [dobKey, dob] of Object.entries(values).filter(([key]) => key.startsWith(`${side}|`) && key.endsWith(dobSuffix))) {
      const [, record] = dobKey.split('|');
      const ageKey = fieldKey(side, record, `${side}Age`);
      values[ageKey] = ageFrom(dob, todayISO());
    }
  }
  for (const [key, dob] of Object.entries(values)) if (key.startsWith('party-person|') && key.endsWith('|personDob')) {
    const ageKey = key.replace(/personDob$/, 'personAge');
    values[ageKey] = ageFrom(dob, todayISO());
  }
  for (const [key, value] of Object.entries(values)) if (key.endsWith('|nalaExtent')) {
    const converted = acreGuntasToSqYards(value);
    if (converted !== null) values[key.replace(/nalaExtent$/, 'convertedExtentText')] = String(converted);
  }
  return { values, evidence, conflicts, unassigned, groups };
}

export function inRecordOrder<T>(items: T[], order: string[] | undefined, id: (item: T) => string): T[] {
  if (!order?.length) return items;
  const ranks = new Map(order.map((key, index) => [key, index]));
  return [...items].sort((a, b) => (ranks.get(id(a)) ?? Infinity) - (ranks.get(id(b)) ?? Infinity));
}
export function appStateFor(draft: Draft): AppState {
  const state = baseAppStateFor(draft);
  if (draft.instrumentId === 'sale' && draft.saleFlow === 'grouped') {
    const total = saleGroupTotals(draft.saleGroups || []).total;
    return { ...state, form: { ...state.form, consid: total === null ? '' : paiseText(total) } };
  }
  return state;
}
function baseAppStateFor(draft: Draft): AppState {
  draft = migratePartyPeople(draft);
  const { values, conflicts } = resolveDraft(draft);
  const records = new Map<string, Record<string, string>>();
  for (const [key, value] of Object.entries(values)) {
    const [role, record, field] = key.split('|');
    const id = `${role}|${record}`;
    const fields = records.get(id) || {};
    fields[field] = value; records.set(id, fields);
  }
  const forRole = (role: Role): ValueRecord[] => [...records].filter(([id]) => id.startsWith(role + '|') && !(role === 'executant' && ['gpa', 'agpa'].includes(saleDocumentForVariant(draft.variantId)) && draft.saleAuthority?.attorneys.some(attorney => id === 'executant|' + attorney.id))).map(([id, fields]) => ({ id: id.split('|')[1], values: fields, docNames: [] }));
  const extractedProperties = forRole('property').filter(r => r.id !== 'transaction');
  // A newly added schedule must remain visible before any manual field or
  // upload has populated it. Preserve IDs discovered in older multi-property
  // sources too, so existing drafts remain readable.
  const propertyIds = ['primary', ...draft.propertyIds, ...extractedProperties.map(record => record.id)]
    .filter((id, index, all) => all.indexOf(id) === index);
  const byPropertyId = new Map(extractedProperties.map(record => [record.id, record]));
  const properties = propertyIds.map(id => byPropertyId.get(id) || ({ id, values: {}, docNames: [] }));
  for (const property of properties) {
    const fields = property.values;
    if (!isHouseCategory(fields.category)) continue;
    const total = fields[STRUCTURE_VALUATION_OVERRIDE]?.trim() || houseStructureTotal(draft.structureDetailsBySchedule[property.id], fields.localAuthorityType || '', fields.roofMaterial);
    if (total) property.values = { ...fields, structValue: total };
  }
  const transaction = forRole('property').find(r => r.id === 'transaction');
  const sellers = forRole('executant'); const buyers = forRole('claimant');
  const linkValues = forRole('link');
  const links = orderedEnclosureIds(linkValues.map(record => record.id), draft.linkPropertyRecords, draft.manual).map(id => linkValues.find(record => record.id === id)!);
  const orderedParties = (side: 'executant' | 'claimant', records: ValueRecord[]) =>
    inRecordOrder([...records].sort((a, b) => Number(b.id === 'primary') - Number(a.id === 'primary')), draft.recordOrder?.[side], record => record.id);
  const orderedSellers = orderedParties('executant', sellers);
  const orderedBuyers = orderedParties('claimant', buyers);
  const primarySeller = orderedSellers[0];
  const primaryBuyer = orderedBuyers[0];
  const linkScheduleId = (record: ValueRecord) => draft.linkPropertyRecords[record.id]
    || draft.sources.find(source => source.assignment?.role === 'link' && source.assignment.record === record.id)?.assignment?.propertyRecord
    || 'primary';
  const linkRecordsBySchedule: Record<string, ValueRecord[]> = {};
  for (const link of links) (linkRecordsBySchedule[linkScheduleId(link)] ??= []).push(link);
  for (const id of Object.keys(linkRecordsBySchedule)) linkRecordsBySchedule[id] = inRecordOrder(linkRecordsBySchedule[id], draft.recordOrder?.['link:' + id], record => record.id);
  const assessmentFor = (scheduleId: string, category: string) => {
    if (!HOUSE_PTIN_PAIR_CATEGORIES.includes(category)) return '';
    const records = linkRecordsBySchedule[scheduleId] || [];
    return records.find(record => record.values.linkOption === 'houseTax' && record.values.bltNo)?.values.bltNo
      || records.find(record => record.values.linkOption === 'assessment' && record.values.bltNo)?.values.bltNo
      || records.find(record => record.values.linkOption === 'houseTax' && record.values.assessmentPtinNo)?.values.assessmentPtinNo
      || '';
  };
  const isTitleAmendment = (record: ValueRecord) => !!titleAmendmentKind(record.values);
  const registeredLinks = links.filter(r => !isTitleAmendment(r) && (r.values.linkOption === 'linkDoc' || (!r.values.linkOption && ['linkDocNo','linkDocType','linkDocDate','linkSro'].some(f=>r.values[f]))));
  const supportingLinks = links.filter(r=>!registeredLinks.includes(r));
  const withIdentification = (values: Record<string, string>, scheduleId: string, propertyValues = values) => {
    const pairs = housePtinPairsForSources(propertyValues, linkRecordsBySchedule[scheduleId] || []);
    const rows = parsePropertyHousePtinPairs(pairs);
    if (rows === null) return values;
    return { ...values, housePtinPairs: pairs, bearingHNo: (propertyValues.category === 'Residential' && propertyValues.bearingHNo) || propertyHousePtinOutput(pairs).houseNos,
      bltNo: rows.map(row => row.ptin).filter(Boolean).join('; ') };
  };
  const primaryLinks = linkRecordsBySchedule.primary || [];
  const primaryRegisteredLink = primaryLinks.find(r => registeredLinks.includes(r));
  const form = { ...EMPTY_FORM, ...properties[0]?.values, ...primarySeller?.values, ...primaryBuyer?.values, ...primaryRegisteredLink?.values, ...transaction?.values };
  if (!form.bltNo) form.bltNo = assessmentFor('primary', properties[0]?.values.category || '');
  const paymentRecords = inRecordOrder(forRole('payment'), draft.recordOrder?.payment, record => record.id);
  const payments: Payment[] = paymentRecords.filter(r => Object.keys(r.values).some(k => !['consid', 'executionDate', 'stampValue', 'stampPaperMargin'].includes(k))).map(r => ({ ...newPayment(), mode: '' as Payment['mode'], ...r.values, id: r.id,
    payer: r.values.payerPartyIds ? formatDeedPartyName(r.values.payer || '') : r.values.payer || '',
    payee: r.values.payeePartyIds ? formatDeedPartyName(r.values.payee || '') : r.values.payee || '',
    filled: (r.values.filled || '').split(',').filter(Boolean), advance: r.values.advance === 'true', tds: r.values.tds === 'true' }));
  const unresolvedFields = Object.keys(conflicts).filter(key => {
    if (key in draft.manual) return false;
    const [role, record] = key.split('|');
    if (role === 'property' && key.endsWith('|structValue') && properties.find(property => property.id === record)?.values.structValue) return false;
    if (role === 'party-person') return false; // person conflicts are resolved on that child only
    if (role === 'executant') return record === primarySeller?.id;
    if (role === 'claimant') return record === primaryBuyer?.id;
    return true;
  }).map(key => key.split('|')[2]);
  const derived = withDerived(withIdentification(form, 'primary', properties[0]?.values || {}));
  for (const field of unresolvedFields) derived[field] = '';
  // Most parties are individuals related as S/o, and nearly every deed is
  // registered in Telangana — default to the common answer instead of
  // blocking generation on a pick most drafters would make anyway. Never
  // overrides a field left blank because of a genuine unresolved conflict.
  const defaultIfUnset = (field: string, value: string) => { if (!derived[field] && !unresolvedFields.includes(field)) derived[field] = value; };
  defaultIfUnset('propState', 'Telangana');
  for (const side of ['executant', 'claimant']) {
    defaultIfUnset(`${side}PartyType`, side === 'executant' && ['gpa', 'agpa'].includes(saleDocumentForVariant(draft.variantId)) ? PARTY_CAPACITY_OPTIONS.find(p => p.startsWith('Principal'))! : 'Individual');
    if (!(side === 'executant' && draft.gpaExecutantsReplaced)) defaultIfUnset(`${side}Relation`, 'S/O');
  }
  for (const field of ['principalOverride','interestAmount','mortgagePartyMode','bankName','bankBranch','officialDesignation']) derived[field] = values[fieldKey('property', 'primary', field)] || '';
  const partyPeopleByParty = Object.fromEntries(Object.keys(draft.partyPeople || {}).map(key => [key, peopleFor(draft, key, { values, conflicts })]));
  if (draft.instrumentId === 'reconveyance' && primarySeller) {
    const partyType = primarySeller.values.executantPartyType;
    const bankVariant = draft.variantId === definitionFor('reconveyance').variants[0].id;
    const bankOpening = partyType === 'Bank' || bankVariant || derived.mortgagePartyMode === 'bank-to-person'
      || (derived.mortgagePartyMode !== 'person-to-person' && !!derived.bankName.trim());
    if (bankOpening && isEntity(primarySeller.values, 'executant')) {
      const representatives = partyPeopleByParty[partyKey('executant', primarySeller.id)]?.representatives.filter(person => person.name.trim()) || [];
      const organizationFields = {
        bankName: primarySeller.values.executantEntityName,
        bankBranch: primarySeller.values.executantEntityBranchOffice,
        officialDesignation: primarySeller.values.executantSignatoryDesignation || (representatives.length === 1 ? representatives[0].designation : ''),
      };
      for (const [field, value] of Object.entries(organizationFields)) {
        if (!(fieldKey('property', 'primary', field) in values)) derived[field] = value || '';
      }
    }
    if (partyType === 'Bank' && !(fieldKey('property', 'primary', 'mortgagePartyMode') in values)) derived.mortgagePartyMode = 'bank-to-person';
  }
  const partyDefaults = (side: 'executant' | 'claimant', values: Record<string, string>) => ({
    ...values,
    [`${side}PartyType`]: values[`${side}PartyType`] || (side === 'executant' && ['gpa', 'agpa'].includes(saleDocumentForVariant(draft.variantId)) ? PARTY_CAPACITY_OPTIONS.find(p => p.startsWith('Principal'))! : 'Individual'),
    [`${side}Relation`]: values[`${side}Relation`] || (side === 'executant' && draft.gpaExecutantsReplaced ? '' : 'S/O'),
  });
  return {
    ...initialState, step: draft.step,
    saleDocument: saleDocumentForVariant(draft.variantId), saleAuthority: draft.saleAuthority,
    deedType: definitionFor(draft.instrumentId || instrumentIdForLegacyType('Sale')).legacyType,
    draft: definitionFor(draft.instrumentId || 'sale').variants.find(v => v.id === draft.variantId)?.label || definitionFor(draft.instrumentId || 'sale').variants[0].label,
    category: properties[0]?.values.category || '', unit: properties[0]?.values.unit || '',
    form: derived, payments, docs: [], fieldSource: {}, fieldEvidence: {}, conflicts: {}, unresolvedFields,
    linkRecordsBySchedule,
    scheduleOrder: draft.recordOrder?.property,
    additionalExecutants: orderedSellers.filter(r => r !== primarySeller).map(r => ({ ...r, values: withDerived(partyDefaults('executant', { ...r.values, executionDate: form.executionDate })) })),
    additionalClaimants: orderedBuyers.filter(r => r !== primaryBuyer).map(r => ({ ...r, values: withDerived(partyDefaults('claimant', { ...r.values, executionDate: form.executionDate })) })),
    partyPeopleByParty,
    primaryClaimantId: primaryBuyer?.id || 'primary',
    primaryExecutantId: primarySeller?.id || 'primary',
    additionalLinkDocuments: registeredLinks.slice(1),
    additionalSchedules: properties.slice(1).map(r => {
      const inferred = assessmentFor(r.id, r.values.category || '');
      return { ...r, values: withIdentification(inferred && !r.values.bltNo ? { ...r.values, bltNo: inferred } : r.values, r.id, r.values),
        category: r.values.category || '', unit: r.values.unit || '' };
    }),
    supportingRecords: supportingLinks.map(r=>({id:r.id,scheduleId:draft.sources.find(s=>s.assignment?.record===r.id)?.assignment?.propertyRecord || 'primary',docName:draft.sources.find(s=>s.assignment?.record===r.id)?.name || '',values:r.values})),
    structureDetailsBySchedule: Object.fromEntries(propertyIds.map(id => [id, draft.structureDetailsBySchedule[id] || newStructureDetails()])),
    vendeeSharesBySchedule: draft.vendeeSharesBySchedule || {},
    vendorSharesBySchedule: draft.vendorSharesBySchedule || {},
    shareExtentOverrides: Object.fromEntries(Object.entries(draft.manual).filter(([key]) => key.includes('|shareExtentSqYards:'))),
    releaseData: draft.releaseData,
    partitionData: draft.partitionData,
    saleFlow: draft.saleFlow, saleGroups: draft.saleGroups, saleSharedTitleIds: draft.saleSharedTitleIds,
  };
}

export function plansFor(draft: Draft, record: string): SourcePlan[] {
  const resolved = resolveDraft(draft);
  const candidates = draft.sources.flatMap(source => (source.result?.plans || []).filter(p => {
    if (source.assignment?.role === 'property') return source.assignment.record === record;
    if (source.assignment?.propertyRecord) return source.assignment.propertyRecord === record;
    const planCandidateIds = new Set(source.result?.candidates.filter(c => c.role === 'property' && c.record === p.record).map(c => `${source.id}:${source.revision}:${c.id}`));
    const related = Object.entries(resolved.evidence).filter(([key, values]) => key.startsWith('property|') && values.some(v => v.sourceId === source.id && (!planCandidateIds.size || planCandidateIds.has(v.id))));
    const records = [...new Set(related.map(([key]) => key.split('|')[1]).filter(r => r !== 'transaction'))];
    const localRecords = new Set(source.result?.candidates.filter(c => c.role === 'property' && !['consid','executionDate','stampValue','stampPaperMargin'].includes(c.field)).map(c => c.record));
    return p.record.toLowerCase() === record || ((planCandidateIds.size > 0 || localRecords.size <= 1) && records.length === 1 && records[0] === record) || (records.length === 0 && p.record === 'primary' && record === 'primary');
  }));
  const supplied = candidates.filter(p => !p.linked);
  return supplied.length ? supplied : candidates.filter(p => p.linked);
}

export const labelFor = (field: string) => field === 'payer' ? 'Vendee (purchaser)' : field === 'payee' ? 'Vendor (seller)' : ALL_FIELDS.find(f => f.id === field)?.label || field.replace(/([A-Z])/g, ' $1');

/** Shared limiter bounds actual API requests, including nested verification calls. */
export { WorkQueue } from './work-queue';

/** People remain subordinate to their organisation, never ownership parties. */
export function peopleFor(draft: Draft, key: string, resolved: { values: Record<string, string>; conflicts?: Record<string, unknown> } = resolveDraft(draft)): PartyPeople {
  const ids = draft.partyPeople?.[key];
  const person = (id: string) => {
    const blank = newPartyRepresentative();
    return Object.fromEntries(Object.keys(blank).map(k => [k, k === 'id' ? id : resolved.values[fieldKey('party-person', id, personField(k))] || (k === 'relation' && !resolved.conflicts?.[fieldKey('party-person', id, 'personRelation')] ? 'S/O' : '')])) as typeof blank;
  };
  return { representatives: inRecordOrder(ids?.representativeIds || [], draft.recordOrder?.['people:' + key], id => id).map(person), members: (ids?.memberIds || []).map(person) };
}
function removePerson(draft: Draft, side: 'executant' | 'claimant', record: string, id: string): Draft {
  const key = partyKey(side, record); const people = draft.partyPeople?.[key];
  if (!people) return draft;
  const keep = (key: string) => !key.startsWith('party-person|' + id + '|');
  return { ...draft, partyPeople: { ...draft.partyPeople, [key]: { representativeIds: people.representativeIds.filter(p => p !== id), memberIds: people.memberIds.filter(p => p !== id) } }, manual: Object.fromEntries(Object.entries(draft.manual).filter(([k]) => keep(k))), choices: Object.fromEntries(Object.entries(draft.choices).filter(([k]) => keep(k))), sources: draft.sources.filter(s => s.assignment?.role !== 'party-person' || s.assignment.record !== id) };
}
/** Idempotent migration; legacy values are retained for recovery. */
export function migratePartyPeople(draft: Draft): Draft {
  const resolved = resolveDraft(draft); let changed = false;
  const partyPeople = { ...draft.partyPeople }; const manual = { ...draft.manual };
  // The designation now identifies committee members in the same person list.
  // Retain IDs so uploads, evidence, choices and all existing details stay bound.
  for (const [key, people] of Object.entries(partyPeople)) {
    if (!people.memberIds?.length) continue;
    for (const id of people.memberIds) {
      const designation = fieldKey('party-person', id, 'personDesignation');
      if (!people.representativeIds.includes(id) && !resolved.values[designation] && !resolved.conflicts[designation]) manual[designation] = 'Member';
    }
    partyPeople[key] = { representativeIds: [...new Set([...people.representativeIds, ...people.memberIds])], memberIds: [] };
    changed = true;
  }
  const keys = [...new Set(Object.keys(resolved.values).filter(k => /^(executant|claimant)\|/.test(k)).map(k => k.split('|').slice(0, 2).join('|')))];
  for (const key of keys) {
    if (partyPeople[key]) continue;
    const [side, record] = key.split('|'); const v = (suffix: string) => resolved.values[key + '|' + side + suffix] || '';
    if (v('PartyType') === 'Local Bodies' || !isEntity({ [side + 'PartyType']: v('PartyType') }, side as 'executant' | 'claimant')) continue;
    let reps: any[] = [];
    try { const parsed = JSON.parse(v('Representatives') || '[]'); if (Array.isArray(parsed)) reps = parsed.filter(p => p && typeof p === 'object'); } catch { /* retain malformed legacy value */ }
    if (!reps.length && v('Name')) reps = [{ ...newPartyRepresentative(), name: v('Name'), relation: v('Relation'), relationName: v('RelativeName'), designation: v('SignatoryDesignation'), dob: v('Dob'), age: v('Age'), aadhaar: v('Aadhaar'), pan: v('Pan'), mobile: v('Mobile'), hNo: v('HNo'), locality: v('Locality'), village: v('Village'), mandal: v('Mandal'), district: v('District'), state: v('State'), pinCode: v('PinCode') }];
    partyPeople[key] = { representativeIds: [], memberIds: [] }; changed = true;
    for (const [index, p] of reps.entries()) {
      const id = 'legacy-' + side + '-' + encodeURIComponent(record) + '-' + index;
      partyPeople[key].representativeIds.push(id);
      for (const k of Object.keys(newPartyRepresentative())) if (k !== 'id' && typeof p[k] === 'string' && p[k]) manual[fieldKey('party-person', id, personField(k))] = p[k];
    }
  }
  return changed ? { ...draft, partyPeople, manual } : draft;
}
