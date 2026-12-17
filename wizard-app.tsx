import { FieldIssueRecord, FieldIssues } from './field-issues';
import './step2-documents.css';
import { partitionPartLabel, partitionScheduleLetter } from './partition';
import { LanguageToggle } from './ui-language/LanguageToggle';
import { getUiLanguage } from './ui-language/store';
import { uiText } from './ui-language/text';
import { PartitionPreview } from './partition-preview';
import { PartitionWorkspace } from './partition-workspace';
import { AccountAdminAccess, DraftingAccountMenu } from './account-gate';
import { accountStore, session } from './account';
import { RecordMove, RecordDropTarget } from './record-move';
import { ReleaseFields } from './release-fields';
import { releaseErrors } from './release';
import { conflictEvidenceKey, inRecordOrder } from './source-draft';
import { orderedEnclosureIds } from './enclosure-records';
import { guardianIds, isMinorParty } from './minor-parties';
import { ageFrom } from './party-age';
import { resolveSroSelection } from './sro-directory';
import { normalizePropertyPlaceName, titleCasePlaceName } from './place-names';
import { titleAmendmentKind, titleAmendmentLabel } from './title-amendments';
import { changeExecutantCapacity, withReplacedExecutantOrder } from './executant-capacity';
import { IconButton } from './icon-button';
import { isMunicipalGift, MUNICIPAL_GIFT_CATEGORIES } from './municipal-gift';
import { LINK_ISSUING_AUTHORITIES } from './link-enclosure';
import { isBankReconveyance, reconveyanceErrors, repaymentFor } from './reconveyance';
import { HOUSE_ROOFS, HOUSE_VALUATION_STAGES, STRUCTURE_VALUATION_OVERRIDE, houseValuationStage, houseStageRate, houseStructurePaise, houseStructureRate, houseStructureTotal, isCompoundWall, isHouseCategory, structureAmount, structureMeasurement, structureUnit } from './house-valuation';
import { formatDeedAmount, formatMoneyInput, stampPaperValue } from './deed-money';
import { RECONVEYANCE_FIELDS } from './fields';
import { applyAuthorityPerson, applyGpaExtraction } from './authority-import';
import { hasPaymentStep, stepsFor, adjacentWorkflowStep, normalizeWorkflowStep } from './workflow-steps';
import { isEntity, partyDisplayName, representativeDesignationOptions } from './party-entities';
import React, { useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { GripVertical, ChevronDown, ChevronUp, Pencil, ArrowLeft, ArrowRight, Check, FileText, FolderOpen, LayoutGrid, Moon, Plus, Search, Sun, Files, ListChecks, CircleCheck, Users, CreditCard, UserRound, Building2, House } from 'lucide-react';
import { SALE_FINAL_OPTIONS, SALE_FINAL_OPTION_IDS } from './sale-final-fields';
import { ALL_FIELDS, HOUSE_PTIN_PAIR_CATEGORIES, PROPERTY_DIMENSIONS, PARTY_CAPACITY_OPTIONS, PERSON_FIELDS, partyKey, personField, GROUPS, groupsForStep, LINK_OPTIONS, TITLE_SECTION_IDS, newPartyRepresentative, newStructureDetail, newStructureDetails, partyEntityFields, ROOF_NATURE_OPTIONS, STRUCTURE_TYPE_OPTIONS, type PartyRepresentative, type PartyType, type StructureDetails } from './fields';
import { STEPS, DEEDS, DRAFTS, CATEGORIES } from './reference';
import { SaleAuthorityEditor } from './sale-authority-ui';
import { FileDropZone } from './file-drop-zone';
import { defaultTemplateForDraft, savedTemplateStatus, templateIsEarlier, updateSavedDeedTemplate } from './template-version-status';
import { POA_RELATIONSHIPS, isGeneralPoa, isFamilyPoa, poaRelationship, poaRelationshipErrors, poaValues } from './poa-options';
import { GIFT_RELATIONSHIPS, giftRelationshipValues } from './gift-options';
import { SALE_DOCUMENT_OPTIONS, partySharesEnabled, saleVariant, saleAuthorityErrors, salePropertyErrors } from './sale-options';
import { HOUSE_OPTIONS, FLAT_OPTIONS, propertyChoice, flatLabel, flatStage, isFinishedHouse } from './flat-options';
import {
  appStateFor, draftReducer, EXTRACTION_VERSION, fieldKey, newDraft,
  peopleFor, plansFor, resolveDraft, type Candidate, type Role, type Source, type SourceResult, WorkQueue,
  type Draft, type Action,
} from './source-draft';
import { acreGuntasToSqYards, extractUpload, extractTemplateFields, fileHash, type ExtractionProfile } from './upload-extraction';
import {
  validateDeedTemplate, appendRegistrationPlans, BUILT_IN_TEMPLATE_SOURCE, fillSaleDeed, MAX_CUSTOM_TEMPLATE_BYTES, saveBlob, scheduleText, inspectTemplateFields,
  loadTitleAmendmentTemplates, titleAmendmentPreview,
  type DeedTemplateSource, type ScheduleMerge,
} from './docx';
import { templateBytes } from './docx';
import { TemplateLibrary } from './template-library';
import { listTemplates, pinFor, requireCurrentDeedRules, sha256, templateRequest } from './template-library-client';
import { libraryFamilyFor } from './template-library-families';
import { DEED_PRESERVATION_VERSION } from './deed-preservation';
import type { TemplatePin } from './template-library-types';
import { compileDeed, renderArtifact, type GenerationManifest } from './deed-compiler';
import { EMPTY_FIELD_CONTRACT, canonicalContract, fieldName, recordScope } from './template-fields';
import { bindTemplateFields, resolveTemplateFieldData, templateRecords, type TemplateRecord, type TemplateFieldInstance } from './template-field-values';
import { TemplateAdditionalFields } from './template-additional-fields';
import { TemplatePlacementSurface, TemplatePlacementFallback } from './template-placement-surface';
import { PlacementRecord, PlacementSlot, PlacementAnchor } from './template-placement-context';
import { PLACEMENT_CATALOG, placementStepIndex } from './template-placement';
import { deedFilename, propertyForm, mergeValues, rewritesFor, scheduleMergesFor, variantFor } from './merge';
import { buildViewModel, type MissingDetail, partyRecords, scheduleRecords, uppercasePartyIdentity, vendeeShareCents, type VendeeSharesBySchedule } from './logic';
import { housePtinPairsForSources, newPropertyHousePtinPair, propertyHousePtinPairsForEditor, serializePropertyHousePtinPairs, type PropertyHousePtinPair } from './property-house-ptin';
import { planPdf, planPng, registrationPlanSvg } from './registration-plan';
import { paymentPatchError, type Payment } from './payments';
import { C, Section, FieldGroup, Button, Empty, ExtractDialog, Input, type ProgressStep } from './ui';
import { deedDate, deedMobile, isMobileNumber } from './deed-format';
import { maskDeedAadhaar } from './deed-aadhaar-export';
import { PaymentCard, AddPayment } from './paymentui';
import { GuidedReferenceStep } from './guided-reference-step';
import { guidedPlanFromDraft } from './guided-reference-integration';
import { samePlan, syncPlanWithDeed } from './step13-reference-plan/src/draft-sync';
import type { PlanDocument as GuidedPlanDocument } from './step13-reference-plan/src/types';
import type { PlanDocument } from './plan-sketch-types';
import type { PlanDocument as ReferencePlanDocument } from './reference-plan/src/types';
import './wizard-app.css';
import './plan-sketch.css';
import './design-refresh.css';
import './workflow-layout.css';
import './workspace-polish.css';
import './compact-workflow.css';
import './finish-workflow.css';
import './property-party-polish.css';
import './workspace-density.css';
import './friendly-workspace.css';
import './workspace-fonts.css';
import './workspace.css';
import './draft-options.css';
import './step1-setup.css';
import { WorkflowNavigation } from './workflow-navigation';
import { GettingStartedGuide } from './screen-guide';
import { DocumentUpload, ReviewIssues } from './workflow-ui';
import { DEED_DEFINITIONS, INSTRUMENT_IDS, definitionFor } from './instruments';
import { releaseGate } from './legal-registry';
import { deleteDeed, listSavedDeeds, openSavedDeed, saveDeed, saveDeeds, type SavedDeed } from './saved-deeds';
import { createDeedBackup, readDeedBackup } from './deed-backup';
import type { FieldRenderer } from './ui';

// Raised from 4: Step 2 now lets a drafter add several document types (link
// deed, house tax, title deed, NALA, permissions) at once, and each upload
// should start extracting immediately rather than queueing behind the first
// four — actual API concurrency is still throttled downstream, in
// upload-extraction.ts's own apiQueue/pageQueue.
const fileQueue = new WorkQueue(10);
const ACCEPT = '.pdf,.docx,.txt,.md,image/jpeg,image/png,image/webp,image/gif';
function StructureDetailsTable({ value, defaultRoof, authority, onChange, onNotice }: { value: StructureDetails; defaultRoof: string; authority: string; onChange: (value: StructureDetails) => void; onNotice: (message: string) => void }) {
  const details = value || newStructureDetails();
  const total = Number(details.totalFloors);
  const ordinalFloor = (floor: number) => {
    const ones = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth'];
    const tens = ['', '', 'Twentieth', 'Thirtieth', 'Fortieth', 'Fiftieth', 'Sixtieth', 'Seventieth', 'Eightieth', 'Ninetieth'];
    const cardinalTens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    if (floor < 20) return `${ones[floor]} Floor`;
    if (floor < 100) return `${floor % 10 ? `${cardinalTens[Math.floor(floor / 10)]} ${ones[floor % 10]}` : tens[Math.floor(floor / 10)]} Floor`;
    return `Floor ${floor}`;
  };
  const floorOptions = ['Cellar', 'Foundation', 'Ground', 'Mezzanine floor', 'Parking', ...Array.from({ length: Number.isInteger(total) && total > 0 ? total : 0 }, (_, i) => ordinalFloor(i + 1))];
  const patchRow = (id: string, patch: Partial<StructureDetails['rows'][number]>) => onChange({ ...details, rows: details.rows.map(row => row.id === id ? { ...row, ...patch } : row) });
  const setTotal = (next: string) => {
    if (next !== '' && (!/^\d+$/.test(next) || Number(next) < 1)) {
      onNotice('Enter a positive whole number for Total Floors.');
      return;
    }
    onChange({ ...details, totalFloors: next });
  };
  const roofOptions = [...HOUSE_ROOFS, ...ROOF_NATURE_OPTIONS];
  const grandTotal = houseStructureTotal(details, authority, defaultRoof);
  const selectedRoof = (row: StructureDetails['rows'][number]) =>
    row.structureType && !STRUCTURE_TYPE_OPTIONS.includes(row.structureType)
      ? roofOptions.includes(row.structureType) ? row.structureType : 'Other / Custom Structure'
      : defaultRoof ? roofOptions.includes(defaultRoof) ? defaultRoof : 'Other / Custom Structure' : '';
  const customRoof = (row: StructureDetails['rows'][number]) => row.structureType === 'Other / Custom Structure'
    ? row.customStructureType : row.structureType && !roofOptions.includes(row.structureType) && !STRUCTURE_TYPE_OPTIONS.includes(row.structureType)
      ? row.structureType : !row.structureType && !roofOptions.includes(defaultRoof) ? defaultRoof : '';
  return <Section title="Structure Details" aside={<span style={{ fontSize: 11, color: C.muted }}>Annexure I-A</span>}>
    <div className="structure-table-scroll" role="region" aria-label="Structure details table" tabIndex={0} style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', minWidth: 1160, borderCollapse: 'collapse', fontSize: 12 }}>
        <thead><tr>{['Total Floors*', 'Floor No.*', 'Roof Type*', 'Stage*', 'Building Age*', 'Measurement', 'Rate (₹)', 'Total Value (₹)', 'Actions'].map(label => <th key={label} style={{ textAlign: 'left', padding: '9px 8px', color: C.paper, background: C.ink, fontSize: 10, letterSpacing: '.06em', textTransform: 'uppercase' }}>{label}</th>)}</tr></thead>
        <tbody>{details.rows.map((row, index) => {
          const wall = isCompoundWall(row);
          const unit = structureUnit(row);
          const amount = houseStructurePaise(row, authority, defaultRoof);
          const stage = houseValuationStage(row.stage);
          const stageRate = stage && stage.percent < 100 ? houseStageRate(row, authority, defaultRoof) : '';
          const legacyStage = !wall && !!row.stage && !stage;
          return <tr key={row.id}>
          <td style={{ padding: 8, border: `1px solid ${C.rule}` }}><input placeholder="No. of floors" type="number" min="1" aria-label="Total floors" value={details.totalFloors} onChange={event => setTotal(event.target.value)} style={{ width: 78, padding: 6, border: `1px solid ${C.goldLight}`, background: C.paper }} /></td>
          <td style={{ padding: 8, border: `1px solid ${C.rule}` }}><select aria-label="Floor number" disabled={wall} value={wall ? '' : row.floorNo} onChange={event => patchRow(row.id, { floorNo: event.target.value })} style={{ minWidth: 130, padding: 6 }}><option value="">Select…</option>{floorOptions.map(option => <option key={option} value={option}>{option.replace(/\s+floor$/i, '').replace(/^Floor\s+/i, '')}</option>)}</select></td>
          <td style={{ padding: 8, border: `1px solid ${C.rule}` }}><select aria-label="Roof Type" value={selectedRoof(row)} onChange={event => patchRow(row.id, { structureType: event.target.value, rateOverride: undefined, customStructureType: event.target.value === 'Other / Custom Structure' ? customRoof(row) : '' })} style={{ minWidth: 180, padding: 6 }}><option value="">Select…</option>{roofOptions.map(option => <option key={option} value={option}>{option}</option>)}</select>{selectedRoof(row) === 'Other / Custom Structure' && <input aria-label="Custom roof type" value={customRoof(row)} onChange={event => patchRow(row.id, { structureType: 'Other / Custom Structure', customStructureType: event.target.value })} placeholder="Describe roof" style={{ marginTop: 6, width: 160, padding: 6, border: `1px solid ${C.goldLight}` }} />}</td>
          <td style={{ padding: 8, border: `1px solid ${C.rule}` }}><select aria-label="Stage" disabled={wall} value={wall ? '' : stage?.value ?? row.stage} onChange={event => patchRow(row.id, { stage: event.target.value })} style={{ minWidth: 150, padding: 6 }}><option value="">Select…</option>{legacyStage && <option value={row.stage}>{row.stage}</option>}{HOUSE_VALUATION_STAGES.map(option => <option key={option.value} value={option.value}>{option.label} ({option.percent}%)</option>)}</select>{legacyStage && <small>Choose a stage with a valuation percentage.</small>}</td>
          <td style={{ padding: 8, border: `1px solid ${C.rule}` }}><input placeholder="Age in years" type="number" min="0" aria-label="Building age" disabled={wall} value={wall ? '' : row.buildingAge} onChange={event => patchRow(row.id, { buildingAge: event.target.value })} style={{ width: 80, padding: 6, border: `1px solid ${C.goldLight}` }} /></td>
          <td style={{ padding: 8, border: `1px solid ${C.rule}` }}><label><span>{unit}</span><input placeholder={unit} aria-label={`Measurement (${unit})`} type="number" min="0" step="any" value={structureMeasurement(row)} onChange={event => patchRow(row.id, { [wall ? 'runningFeet' : 'builtUpAreaSqFt']: event.target.value })} style={{ width: 100, padding: 6, border: `1px solid ${C.goldLight}` }} /></label></td>
          <td style={{ padding: 8 }}><label><span>Per {unit}</span><input placeholder={`₹ per ${unit}`} aria-label={`Rate (₹ per ${unit})`} inputMode="decimal" value={formatMoneyInput(houseStructureRate(row, authority, defaultRoof))} onChange={event => patchRow(row.id, { rateOverride: event.target.value.replace(/,/g, '') })} style={{ width: 100, padding: 6 }} /></label>{stageRate && <small style={{ display: 'block' }}>Stage rate ₹{formatMoneyInput(stageRate)} per {unit}</small>}</td>
          <td style={{ padding: 8 }}><input aria-label="Total Value (₹)" readOnly value={amount === null ? '' : formatDeedAmount(structureAmount(amount))} style={{ width: 100, padding: 6 }} /></td>
          <td style={{ padding: 8, border: `1px solid ${C.rule}`, whiteSpace: 'nowrap' }}><RecordMove scope="structure" id={row.id} ids={details.rows.map(item => item.id)} onChange={ids => onChange({ ...details, rows: inRecordOrder(details.rows, ids, item => item.id) })} /><button type="button" className="gold" aria-label="Add structure row" onClick={() => onChange({ ...details, rows: [...details.rows, newStructureDetail()] })}>+</button><IconButton label={`Delete structure row ${index + 1}`} onClick={() => onChange({ ...details, rows: details.rows.length > 1 ? details.rows.filter(item => item.id !== row.id) : [newStructureDetail()] })} style={{ marginLeft: 6 }} /></td>
        </tr>})}</tbody>
      </table>
    </div>

    <p><strong>Grand total: {grandTotal ? `₹${formatDeedAmount(grandTotal)}` : '—'}</strong></p>
  </Section>;
}

function HousePtinPairsEditor({
  serialized, legacyHouseNo, legacyPtin, onChange,
}: {
  serialized: string; legacyHouseNo: string; legacyPtin: string; onChange: (value: string) => void;
}) {
  const rows = propertyHousePtinPairsForEditor(serialized, legacyHouseNo, legacyPtin);
  const save = (next: PropertyHousePtinPair[]) => onChange(serializePropertyHousePtinPairs(next));
  const patchRow = (id: string, patch: Partial<Pick<PropertyHousePtinPair, 'houseNo' | 'ptin'>>) =>
    save(rows.map(row => row.id === id ? { ...row, ...patch } : row));
  return <section className="house-ptin-pairs" aria-label="House number and PTIN pairs">
    <div className="house-ptin-pairs-heading">


    </div>
    <div className="house-ptin-pairs-list">
      {rows.map((row, index) => <div className="house-ptin-pair-row" key={row.id}>
        <label>
          <span>H.No. {index + 1}</span>
          <input aria-label={`H.No. for PTIN pair ${index + 1}`} value={row.houseNo}
            onChange={event => patchRow(row.id, { houseNo: event.target.value })} placeholder="e.g. 6-1-142" />
        </label>
        <label>
          <span>PTIN Number / Assessment Number {index + 1}</span>
          <input aria-label={`PTIN for H.No. ${index + 1}`} value={row.ptin}
            onChange={event => patchRow(row.id, { ptin: event.target.value })} placeholder="Property tax ID" />
        </label>
        <RecordMove scope="house-ptin" id={row.id} ids={rows.map(item => item.id)} onChange={ids => save(inRecordOrder(rows, ids, item => item.id))} />
        <button type="button" className="quiet house-ptin-remove" aria-label={`Remove H.No./PTIN pair ${index + 1}`}
          onClick={() => save(rows.filter(item => item.id !== row.id))}>Remove</button>
      </div>)}
    </div>
    <button type="button" className="quiet house-ptin-add" onClick={() => save([...rows, newPropertyHousePtinPair()])}>
      + Add identifier row
    </button>
  </section>;
}

type ExtractStep = { id?: string; title: string; state: 'queued' | 'running' | 'done' | 'review' | 'error' };
type PendingReview = { id: string; sourceName: string; assignment?: Source['assignment']; candidate: Candidate };

function reviewTarget(review: PendingReview) {
  const { candidate, assignment } = review;
  if (candidate.role === 'unassigned' && assignment && (assignment.role === 'executant' || assignment.role === 'claimant')) {
    return { role: assignment.role, record: assignment.record, field: candidate.field.replace(/^party/, assignment.role) };
  }
  if (candidate.role === 'unassigned') return null;
  return {
    role: candidate.role,
    record: candidate.role === 'property'
      ? assignment?.propertyRecord || candidate.record
      : assignment?.role === candidate.role ? assignment.record : candidate.record,
    field: candidate.field,
  };
}

/** A visible-but-disputed read must be confirmed before it enters the deed. */
function UnverifiedReviewDialog({ review, onConfirm, onDismiss }: {
  review: PendingReview | null;
  onConfirm: (review: PendingReview, value: string) => void;
  onDismiss: () => void;
}) {
  const [value, setValue] = useState('');
  useEffect(() => setValue(review?.candidate.value || ''), [review?.id]);
  if (!review) return null;
  const { candidate } = review;
  const target = reviewTarget(review);
  const label = [...ALL_FIELDS, ...PERSON_FIELDS].find(field => field.id === candidate.field)?.label || candidate.field;
  return <div className="dc-veil" role="dialog" aria-modal="true" aria-labelledby="unverified-review-title"
    style={{ position: 'fixed', inset: 0, zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'rgba(22,19,15,.44)', backdropFilter: 'blur(2px)' }}>
    <div className="dc-card" style={{ width: 'min(540px,100%)', background: C.paper, border: `1px solid ${C.rule}`, boxShadow: '0 24px 60px rgba(22,19,15,.28)', padding: '22px 24px 20px' }}>
      <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: '.08em', color: C.gold }}>CONFIRM SOURCE READING</p>
      <h2 id="unverified-review-title" style={{ margin: '6px 0 8px', fontFamily: C.serif, fontSize: 21, color: C.ink }}>Verify {label}</h2>

      <p style={{ margin: '0 0 6px', fontSize: 11, color: C.mutedSoft }}>{review.sourceName} · page {candidate.page || 'source'}</p>
      <blockquote style={{ margin: '0 0 14px', padding: '10px 12px', borderLeft: `3px solid ${C.goldLight}`, background: C.ground, fontSize: 12, lineHeight: 1.55 }}>{candidate.quote}</blockquote>
      <label style={{ display: 'block', fontSize: 12, color: C.body }}>Confirmed value
        <input placeholder="Enter confirmed value" autoFocus value={value} onChange={event => setValue(event.target.value)}
          style={{ display: 'block', boxSizing: 'border-box', width: '100%', marginTop: 5, padding: '9px 10px', border: `1px solid ${C.goldLight}`, background: 'transparent', color: C.ink, fontSize: 14 }} />
      </label>
      {!target && <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--dc-danger)' }}>This reading has no assigned deed role, so it cannot be added automatically.</p>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
        <Button kind="ghost" onClick={onDismiss}>Leave blank</Button>
        <Button kind="gold" disabled={!target || !value.trim()} onClick={() => onConfirm(review, value.trim())}>Confirm and use value</Button>
      </div>
    </div>
  </div>;
}

/** Keep upload feedback actionable; extracted values are shown in the form itself. */
function SourceFeedback({ sources }: { sources: Source[]; visibleFields?: string[] }) {
  const needsClearerUpload = sources.some(source => source.status === 'error' || !!source.error
    || source.result?.notes.some(note => /could not be read/i.test(note)));
  const pending = sources.some(source => source.status === 'queued' || source.status === 'reading');
  const finished = sources.filter(source => source.status === 'done');
  if (!sources.length) return null;
  return <div role="status" className="source-review-status">
    {pending && <p>Reading document…</p>}
    {finished.map(source => <p key={source.id}>Read: {source.name}. Check the filled fields against the original.</p>)}
    {needsClearerUpload && <p className="notice">Some details could not be filled. Enter them below or upload a clearer copy.</p>}
  </div>;
}

type LinkStageStatus = 'loading' | 'error' | 'review' | 'done' | null;

/**
 * Kept at module scope so form edits do not change its React component type.
 * A component declared inside WizardApp is a new function on every render,
 * which remounts (and blurs) its input children after each keystroke.
 */
function LinkStageGate({ status, loading, children }: { status: LinkStageStatus; loading: string; children: React.ReactNode }) {
  return <>
    {status === 'loading' && <Empty>{loading} You can continue entering or correcting the fields below.</Empty>}
    {status === 'error' && <Empty>Automatic extraction could not finish for this step. You can enter the details manually.</Empty>}
    {status === 'review' && <Empty>Some extracted details need review. Confirm the visible values or enter them manually.</Empty>}
    {children}
  </>;
}

/** A section-scoped upload whose extraction is allowed to fill only that section. */
function ScopedSectionUpload({ label, busy, onUpload }: { label: string; busy?: boolean; onUpload: (files: File[]) => void }) {
  return <DocumentUpload label={`Add a document for ${label.toLowerCase()}`} busy={busy} onUpload={onUpload} />;
}

/** The named passes a document goes through while it's being read, ticked off as each completes. */
/** One role-scoped field group, bound to a specific record through the draft's manual-edit dispatch. */
function partyIdentityGroups(group: import('./fields').Group): import('./fields').Group[] {
  const isAddress = (id: string) => /(?:HNo|Locality|Village|Mandal|District|State|PinCode)$/.test(id);
  return [
    { ...group, title: 'Personal details', telugu: undefined, note: '', fields: group.fields.filter(field => !isAddress(field.id)) },
    { ...group, title: 'Residential address', telugu: undefined, note: '', fields: group.fields.filter(field => isAddress(field.id)) },
  ].filter(item => item.fields.length);
}

function RecordFieldGroup({
  role, record, category, step, resolved, edit, label, onDelete, deleteLabel, fallbackValues, hidePartyType, omitConsideration, afterField, groupsOverride, renderField, requireIdentityRelation,
}: {
  role: Role; record: string; category: string; step: number;
  resolved: ReturnType<typeof resolveDraft>; edit: (role: Role, record: string, field: string, value: string) => void;
  label?: string;
  afterField?: (fieldId: string) => React.ReactNode;
  groupsOverride?: import('./fields').Group[];
  renderField?: FieldRenderer;
  fallbackValues?: Record<string, string>;
  hidePartyType?: boolean;
  requireIdentityRelation?: boolean;
  omitConsideration?: boolean;
  /** When set, the first group renders a delete action for this whole record. */
  onDelete?: () => void;
  deleteLabel?: string;
}) {
  const groups = (groupsOverride || groupsForStep(step, category)).map(group => ({ ...group, fields: group.fields.map(field => field.id === role + 'Relation' && requireIdentityRelation ? { ...field, label: 'Relation (required)', required: true, hint: 'Choose this principal’s identity relation (S/O, W/O, D/O or C/O), then enter the father’s / relative’s name. Required before downloading the deed.' } : field.id === role + 'Age' && resolved.values[fieldKey(role, record, role + 'Dob')] ? { ...field, derived: true } : field).filter(f => (!hidePartyType || (!f.id.endsWith('PartyType') && !/(?:Guardian|Court|Ward)/.test(f.id))) && (!omitConsideration || f.id !== 'consid')) })).flatMap(group => {
    if ((role !== 'executant' && role !== 'claimant') || !hidePartyType) return [group];
    return partyIdentityGroups(group);
  }).map(group => {
    if (step !== 4 || role !== 'property') return group;
    const rateIndex = group.fields.findIndex(field => field.id === 'govtRate');
    if (rateIndex < 0) return group;
    const calculatedValue = {
      id: 'calculatedLandMarketValue', label: 'Calculated market value (extent × basic rate)',
      type: 'money' as const, derived: true, span: 2 as const,
    };
    return { ...group, fields: [...group.fields.slice(0, rateIndex + 1), calculatedValue, ...group.fields.slice(rateIndex + 1)] };
  });
  if (!groups.length) return null;
  const form: Record<string, string> = {};
  // Party relation must follow the same resolved record used by validation.
  // In particular, imported GPA principals must never display an unsaved S/O.
  const defaults: Record<string, string> = { [`${role}PartyType`]: 'Individual', propState: 'Telangana' };
  // Extent (Sq. Meters) follows Extent (Sq. Yards) live, the same way it
  // already does when typed by hand — regardless of whether the yard figure
  // arrived by typing or by AI extraction from an uploaded property record.
  const sqYards = role === 'property' ? Number(resolved.values[fieldKey(role, record, 'extentSqYards')]) : NaN;
  const sqMeters = Number.isFinite(sqYards) && sqYards > 0 ? String(Math.round(sqYards * 0.836127 * 100) / 100) : '';
  const marketExtent = Number(String(resolved.values[fieldKey(role, record, 'extentSqYards')] || '').replace(/,/g, ''));
  const marketRate = Number(String(resolved.values[fieldKey(role, record, 'govtRate')] || '').replace(/,/g, ''));
  const calculatedLandMarketValue = marketExtent > 0 && marketRate > 0 && Number.isFinite(marketExtent * marketRate)
    ? String(Math.round(marketExtent * marketRate)) : '';
  for (const g of groups) for (const f of g.fields)
    form[f.id] = f.id === 'extentSqMeters' && sqMeters ? sqMeters
      : f.id === 'calculatedLandMarketValue' ? calculatedLandMarketValue
      : (['consid', 'executionDate', 'stampPaperMargin', 'stampPaperCount', 'stampValue'].includes(f.id) ? resolved.values[fieldKey('property', 'transaction', f.id)] : undefined)
        ?? resolved.values[fieldKey(role, record, f.id)] ?? fallbackValues?.[f.id] ?? defaults[f.id] ?? '';
  if ('stampValue' in form) form.stampValue = stampPaperValue(form);
  const renderGroup = (g: import('./fields').Group) => (
      <FieldGroup
        key={g.title}
        afterField={afterField}
        renderField={renderField}
        group={label ? { ...g, title: `${g.title} — ${label}` } : g}
        form={form}
        setField={(id, v) => id === 'executionDate' ? edit('property', 'transaction', id, v) : edit(role, record, id, v)}
      />
  );
  const propertySheet = role === 'property' && step === 3;
  const boundaries = groups.filter(group => /^(Boundaries|Dimensions)/.test(group.title));
  return <PlacementRecord scope={role} id={record}>
    {propertySheet ? <div className="schedule-sheet-fields">
      <div>{groups.filter(group => group.title === 'Property identification').map(renderGroup)}</div>
      <div>{boundaries.map(renderGroup)}</div>
      {groups.filter(group => group.title !== 'Property identification' && !boundaries.includes(group)).map(renderGroup)}
    </div> : hidePartyType && groups.length === 2 ? <div className="paper-party-fields">{groups.map(renderGroup)}</div> : groups.map(renderGroup)}
    {onDelete && <IconButton label={deleteLabel || `Delete ${label || role}`} onClick={onDelete} />}
  </PlacementRecord>;
}

/**
 * Step 1's record card. Which of the five document types this is was chosen
 * once, at creation (via AddLinkDocument below) — the row stays that type.
 */
function LinkRecordCard({
  record, resolved, edit, label, onDelete, onUpload, busy, sources,
}: {
  record: string; resolved: ReturnType<typeof resolveDraft>;
  edit: (role: Role, record: string, field: string, value: string) => void;
  label?: string; onDelete?: () => void;
  onUpload: (files: File[]) => void;
  busy?: boolean;
  sources: Source[];
}) {
  const selectedId = resolved.values[fieldKey('link', record, 'linkOption')] || 'linkDoc';
  const option = LINK_OPTIONS.find(o => o.id === selectedId) || LINK_OPTIONS.find(o => o.id === 'linkDoc')!;
  const form: Record<string, string> = {};
  // Square-yard equivalent follows the Acre-Guntas extent live, the same way
  // it already does when typed by hand — regardless of whether nalaExtent
  // arrived by typing or by AI extraction from an uploaded NALA order.
  const nalaExtent = resolved.values[fieldKey('link', record, 'nalaExtent')];
  const convertedExtent = nalaExtent ? acreGuntasToSqYards(nalaExtent) : null;
  for (const f of option.fields)
    form[f.id] = f.id === 'convertedExtentText' && convertedExtent !== null
      ? String(convertedExtent) : resolved.values[fieldKey('link', record, f.id)] || '';
  const input = useRef<HTMLInputElement>(null);
  return <section className="panel link-record">
    <h2>{option.label}{label ? ` — ${label}` : ''}</h2>
    <FileDropZone as="label" className="link-upload" disabled={busy}>
      <span>{busy ? 'Reading…' : `Upload this ${option.label.toLowerCase()} to fill the fields below`}</span>
      <input ref={input} type="file" accept={ACCEPT} multiple disabled={busy} hidden
        onChange={e => { const files = [...(e.target.files || [])]; if (files.length) onUpload(files); e.target.value = ''; }} />
      <button type="button" className="gold" disabled={busy} onClick={() => input.current?.click()}>Choose file(s) or photo</button>
    </FileDropZone>
    <SourceFeedback sources={sources} visibleFields={option.id === 'linkDoc' ? ['linkDocType', 'linkDocNo', 'linkDocDate', 'linkSro'] : undefined} />
    <FieldGroup group={{ placementSection: 'link-' + option.id, step: 1, title: option.label, note: option.note, fields: option.fields }} form={form} setField={(id, v) => edit('link', record, id, v)} />
    {onDelete && <IconButton label={`Delete ${label || 'document'}`} onClick={onDelete} />}
  </section>;
}

function TitlePointCard({ option, record, ordinal, form, onField, onUpload, sources, busy, onDelete, uploadRecovery, instrument, variant, templateSource }: {
  option: (typeof LINK_OPTIONS)[number]; record: string; ordinal?: number; form: Record<string, string>;
  onField: (field: string, value: string) => void; onUpload: (files: File[]) => void;
  sources: Source[]; busy: boolean; onDelete?: () => void; uploadRecovery?: React.ReactNode;
  instrument: Draft['instrumentId']; variant: string; templateSource: DeedTemplateSource;
}) {
  const visibleFields = option.fields.filter(field => !field.hidden && (instrument === 'sale' || !field.id.startsWith('recital')));
  const amendmentValues = { ...form, linkOption: option.id };
  const kind = titleAmendmentKind(amendmentValues);
  const [templates, setTemplates] = useState<Awaited<ReturnType<typeof loadTitleAmendmentTemplates>>>({});
  const [previewError, setPreviewError] = useState('');
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const active = !!kind;
  useEffect(() => {
    let current = true;
    setTemplates({}); setPreviewError(''); setPreviewLoaded(false);
    if (active) void loadTitleAmendmentTemplates(instrument, variant, templateSource).then(value => { if (current) { setTemplates(value); setPreviewLoaded(true); } }).catch(error => { if (current) setPreviewError(error instanceof Error ? error.message : 'Could not load the selected Word recital.'); });
    return () => { current = false; };
  }, [active, instrument, variant, templateSource]);
  const showLinkEnclosure = option.id === 'linkDoc' || !!kind;
  const label = kind ? titleAmendmentLabel(kind) : option.id === 'linkDoc' ? 'Link Deed' : option.id === 'permissions' ? 'House Permission' : option.label;
  const [expanded, setExpanded] = useState(false);
  return <section className="panel link-record" aria-label={`${label} ${ordinal || 1}`} tabIndex={-1} data-record-id={record} data-title-point={option.id} data-title-amendment={kind}>
    <div className="document-card-heading" draggable tabIndex={0} title="Drag to reorder, or use Alt + Up / Down" aria-label={label + ". Drag to reorder, or use Alt and arrow keys"}><span className="document-card-icon"><GripVertical size={20} aria-hidden="true" /></span><div><h3>{label}{ordinal ? ' ' + ordinal : ''}</h3></div><button type="button" className="quiet document-card-toggle" draggable={false} onDragStart={event => { event.preventDefault(); event.stopPropagation(); }} aria-label={(expanded ? 'Collapse ' : 'Expand ') + label + ' ' + (ordinal || 1)} aria-expanded={expanded} aria-controls={'document-body-' + record} onClick={() => setExpanded(value => !value)}>{expanded ? <ChevronUp size={20} aria-hidden="true" /> : <ChevronDown size={20} aria-hidden="true" />}</button></div>
    {uploadRecovery}
    <div id={'document-body-' + record} hidden={!expanded}><FieldIssueRecord.Provider value={record}>

    <DocumentUpload label={`Upload ${option.id === 'linkDoc' ? 'a Link Deed' : option.label.toLowerCase()}`} busy={busy} multiple onUpload={onUpload} />
    <SourceFeedback sources={sources} visibleFields={visibleFields.map(field => field.id)} />
    {option.id === 'landLayoutLrs' ? [
      ['Vacant Land Tax / Assessment', 'vltNo'],
      ['Approved Layout', 'layoutFileNo'],
      ['LRS 2020 Application', 'lrsApplicationNo', 'lrsApplicationDate'],
      ['LRS Proceeding', 'lrsProceedingNo', 'lrsProceedingDate'],
    ].map(([title, ...ids]) => <FieldGroup key={title} group={{ placementSection: 'link-' + option.id, step: 1, title, note: '', fields: visibleFields.filter(field => ids.includes(field.id)) }} form={form} setField={onField} />)
      : <FieldGroup group={{ placementSection: 'link-' + option.id, step: 1, title: '', note: '', fields: visibleFields }} form={form} setField={onField} />}
    {instrument === 'sale' && form.recitalPartySelection && <p role="status">
      This paragraph will use <strong>{form.recitalPartySelection}</strong>.{' '}
      <button type="button" className="quiet" onClick={() => onField('recitalPartyReview', '')}>Review name choice</button>
    </p>}
    {instrument === 'sale' && option.id === 'linkDoc' && <details className="sale-title-history"><summary>Historical title and RERA particulars from this Link Deed</summary>

      {SALE_FINAL_OPTIONS.map(history => <FieldGroup key={history.id} group={{placementSection:'link-'+history.id,step:1,title:history.label,note:history.note,fields:history.fields.filter(field => !field.hidden)}} form={form} setField={onField} />)}
    </details>}
    {showLinkEnclosure && <div className="deed-field-grid">
      <label className="deed-field"><span>Document issuing authority</span>
        <select value={form.municipalLinkAuthority} onChange={event => onField('municipalLinkAuthority', event.target.value)}>
          <option value="">Select issuing authority</option>
          {LINK_ISSUING_AUTHORITIES.map(authority => <option key={authority}>{authority}</option>)}
        </select>
      </label>

    </div>}
    {kind && <div className="notice title-amendment-preview" aria-label="Applicable deed recital">
      <strong role="status">{titleAmendmentLabel(kind)} recital selected</strong>

      {previewError ? <p role="alert">{previewError}</p> : templates[kind] ? <p className="title-amendment-prose">{titleAmendmentPreview(templates[kind]!, amendmentValues, kind)}</p> : previewLoaded ? <p role="alert">The selected Word template has no {titleAmendmentLabel(kind)} recital. Use the current default or restore that paragraph to include this record.</p> : <p>Loading the selected Word recital…</p>}

    </div>}
    {onDelete && <IconButton label={`Delete ${label} details`} onClick={() => {
      const numberField = visibleFields.find(field => /(?:No|Number|Ref)$/.test(field.id) && form[field.id]);
      const number = form.linkDocNo || (numberField && form[numberField.id]);
      const dates = visibleFields.filter(field => field.type === 'date');
      const matchingDate = numberField && dates.find(field => field.id === numberField.id.replace(/No$/, 'Date'));
      const date = form.linkDocDate || (matchingDate && form[matchingDate.id]) || (dates.length === 1 ? form[dates[0].id] : '');
      const details = [number && `No. ${number}`, date && (deedDate(date) || date)].filter(Boolean).join(' · ');
      if (window.confirm(`Remove ${label} ${ordinal || 1}${details ? ` (${details})` : ''}? Its fields and uploaded files will be removed.`)) onDelete();
    }} />}
    </FieldIssueRecord.Provider></div>
  </section>;
}

function addDocumentsAndOpenCard(add: () => string[]) {
  const x = window.scrollX, y = window.scrollY;
  const focused = document.activeElement as HTMLElement | null;
  let added: string[] = [];
  flushSync(() => { added = add(); });
  focused?.focus({ preventScroll: true }); window.scrollTo(x, y);
  document.dispatchEvent(new CustomEvent('step2-document-added', { detail: added }));
}

function AddLinkDocument({ onAdd, sale = false }: { sale?: boolean; onAdd: (optionId: string) => string }) {
  const [picking, setPicking] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => { const announce = (event: Event) => { setAdded((event as CustomEvent<string[]>).detail); setNotice('Document added.'); }; document.addEventListener('step2-document-added', announce); return () => document.removeEventListener('step2-document-added', announce); }, []);
  const close = () => { flushSync(() => setPicking(false)); trigger.current?.focus({ preventScroll: true }); };
  const continueWith = (ids: string[]) => {
    const x = window.scrollX, y = window.scrollY;
    flushSync(() => { setAdded(ids.map(onAdd)); setNotice(ids.length + (ids.length === 1 ? ' document added.' : ' documents added.')); setPicking(false); });
    trigger.current?.focus({ preventScroll: true }); window.scrollTo(x, y);
  };
  return <div className="document-add-control"><button ref={trigger} type="button" className="primary" aria-expanded={picking} onClick={() => setPicking(value => !value)}>+ Add document</button>
    {picking && <div className="document-picker"><MultiPicker sale={sale} onCancel={close} onContinue={continueWith} /></div>}
    <div className="document-added-notice"><span role="status">{notice}</span>{added.length > 0 && <button type="button" className="quiet" onClick={() => {
      const card = document.querySelector<HTMLElement>('.link-record[data-record-id="' + CSS.escape(added[0]) + '"]');
      if (!card) return; card.querySelector<HTMLButtonElement>('[aria-expanded="false"]')?.click(); card.focus({ preventScroll: true }); card.scrollIntoView({ block: 'center' });
    }}>View document</button>}</div>
  </div>;
}

/** Checkbox-style tile picker for choosing one or several document types before any upload happens. */
function MultiPicker({ onContinue, onCancel, sale = false }: { sale?: boolean; onContinue: (ids: string[]) => void; onCancel: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (id: string) => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  return <>
    <div className="add-document-row">
      <span>Document type</span>
      <button type="button" className="quiet" onClick={onCancel}>Cancel</button>
    </div>
    <div className="picker-grid">
      {[...TITLE_SECTION_IDS, ...(sale ? SALE_FINAL_OPTION_IDS : [])].map(id => LINK_OPTIONS.find(o => o.id === id)!).map(o => (
        <button key={o.id} type="button" className={`picker-tile${selected.includes(o.id) ? ' selected' : ''}`} aria-pressed={selected.includes(o.id)} onClick={() => toggle(o.id)}>
          <b>{o.id === 'linkDoc' ? 'Link Deed' : o.label}</b>
        </button>
      ))}
    </div>
    <button type="button" className="primary" disabled={!selected.length} onClick={() => onContinue(selected)} style={{ marginTop: 10 }}>
      Continue with {selected.length || 0} document{selected.length === 1 ? '' : 's'}
    </button>
  </>;
}

/**
 * One executant/claimant record's own Aadhaar/ID upload box, sitting above its
 * field group so a photo or scan fills that specific person's fields — never a
 * different record's — the same way LinkRecordCard scopes an upload to one row.
 */
function PartyRecordCard({
  role, record, category, step, resolved, edit, label, onDelete, onUpload, busy, sources, draft, dispatch, upload, choose, shareFields, relationshipFields, onCapacityChange,
}: {
  onCapacityChange?: (value: string) => void;
  shareFields?: React.ReactNode;
  relationshipFields?: React.ReactNode;
  role: 'executant' | 'claimant'; record: string; category: string; step: number;
  resolved: ReturnType<typeof resolveDraft>; edit: (role: Role, record: string, field: string, value: string) => void;
  label?: string; onDelete?: () => void; onUpload: (files: File[]) => void; busy?: boolean; sources: Source[];
  draft: Draft; dispatch: React.Dispatch<Action>;
  upload: (files: File[], assignment: { role: Role; record: string }, profile: ExtractionProfile) => void;
  choose: (key: string, candidateId: string) => void;
}) {
  const state = appStateFor(draft);
  const ownParty = partyRecords(state, role).find((party, index) => (index ? party.id : (role === 'executant' ? state.primaryExecutantId : state.primaryClaimantId) || 'primary') === record);
  const savedPartyType = (resolved.values[fieldKey(role, record, role + 'PartyType')] || (role === 'executant' && (state.saleDocument === 'gpa' || state.saleDocument === 'agpa') ? PARTY_CAPACITY_OPTIONS.find(p => p.startsWith('Principal'))! : 'Individual')) as PartyType;
  const sharedReleasorForm = draft.instrumentId === 'release' || draft.instrumentId === 'reconveyance';
  const partyType = sharedReleasorForm && savedPartyType === 'Bank' ? 'Company' : savedPartyType;
  const partyValues = ownParty?.values || {};
  const guardianCard = partyType.startsWith('Guardian');
  const guardianCapacity = PARTY_CAPACITY_OPTIONS.find(option => option.startsWith('Guardian'))!;
  const minorParty = !guardianCard && isMinorParty(partyValues, role);
  const linkedGuardians = role === 'claimant' && minorParty ? guardianIds(partyValues) : [];
  const guardianOptions = role === 'claimant' && minorParty
    ? partyRecords(state, 'claimant').map((party, index) => ({ ...party, id: index ? party.id : state.primaryClaimantId || 'primary' }))
      .filter(party => party.id !== record && (party.values.claimantPartyType || '').startsWith('Guardian'))
    : [];
  const guardianRelationshipField = ALL_FIELDS.find(field => field.id === role + 'GuardianRelationship')!;
  const legacyMinor = role === 'claimant' && minorParty && !linkedGuardians.length && !!partyValues.claimantGuardianName;
  const guardianDob = partyValues[role + 'GuardianDob'];
  const guardianIdentityFields = ALL_FIELDS.filter(field => field.id.startsWith(role + 'Guardian') && !field.hidden && field !== guardianRelationshipField).map(field => {
    if (field.id === role + 'GuardianAge' && guardianDob) return { ...field, derived: true };
    if (field.id !== role + 'GuardianRelation') return field;
    const savedRelation = partyValues[field.id];
    return savedRelation && !field.options?.includes(savedRelation) ? { ...field, options: [...(field.options || []), savedRelation] } : field;
  });
  const entity = isEntity({ [role + 'PartyType']: partyType }, role);
  const people = peopleFor(draft, partyKey(role, record), resolved);
  const society = partyType === 'Society / Association' || partyType === 'Society / Trust';
  const entityFields = partyEntityFields(role, partyType, true).filter(f => !f.hidden).sort((a, b) => Number(b.id === role + 'EntityName') - Number(a.id === role + 'EntityName'));
  const addressField = (id: string) => /Entity(?:Address|CommunicationAddress|CommunicationSame|HNo|Locality|Village|Mandal|District|State|PinCode|Landmark|BranchOffice)$/.test(id);
  const same = resolved.values[fieldKey(role, record, role + 'EntityCommunicationSame')] === 'Yes';
  const entityForm = Object.fromEntries(entityFields.map(f => [f.id, f.id === role + 'EntityCommunicationAddress' && same ? resolved.values[fieldKey(role, record, role + 'EntityAddress')] || '' : resolved.values[fieldKey(role, record, f.id)] || '']));
  const personList = () => {
    const rows = people.representatives;
    return <Section title={society ? 'Representatives / members' : 'Authorised representatives'}>
      <p>{society ? 'Add each person once and choose a designation, such as President, Vice President or Member. Each person has an independent ID upload and complete address.' : 'Add every person authorised to represent this organisation. Each person has an independent ID upload and complete address.'}</p>
      {rows.map((person, index) => {
        const ownSources = draft.sources.filter(s => s.assignment?.role === 'party-person' && s.assignment.record === person.id);
        const form = Object.fromEntries(PERSON_FIELDS.map(f => [f.id, resolved.values[fieldKey('party-person', person.id, f.id)] || (f.id === 'personRelation' ? 'S/O' : '')]));
        const fields = PERSON_FIELDS.map(field => field.id === 'personDesignation' ? { ...field, type: 'select' as const, allowCustom: true, options: representativeDesignationOptions(partyType), hint: 'Choose a designation or type your own.' } : field.id === 'personAge' && form.personDob ? { ...field, derived: true } : field);
        return <div className="representative-card" key={person.id} data-person-id={person.id}>
          <div className="representative-heading"><RecordMove scope={'people:' + partyKey(role, record)} id={person.id} ids={rows.map(item => item.id)} onChange={ids => dispatch({ type: 'record-order', scope: 'people:' + partyKey(role, record), ids })} /><b>Representative {index + 1}</b><IconButton label={`Delete representative ${index + 1}`} onClick={() => dispatch({ type: 'remove-person', side: role, record, id: person.id })} /></div>
          <ScopedSectionUpload label="representative" busy={ownSources.some(s => s.status === 'reading' || s.status === 'queued')} onUpload={files => upload(files, { role: 'party-person', record: person.id }, 'party-person')} />
          <SourceFeedback sources={ownSources} />
          <FieldGroup group={{ step, title: 'Representative ' + (index + 1) + ' details', cols: 3, fields }} form={form} setField={(id, value) => edit('party-person', person.id, id, value)} />
          {fields.map(f => {
            const key = fieldKey('party-person', person.id, f.id); const conflict = resolved.conflicts[key]; const evidence = resolved.evidence[key];
            return conflict ? <div className="notice" key={key}><b>Review {f.label}</b>{conflict.map(c => <button type="button" key={c.id} className="quiet" onClick={() => choose(key, c.id)}>Use {c.value} — {c.sourceName}</button>)}</div> : evidence?.length ? <small className="person-evidence" key={key}>{f.label}: {evidence[0].sourceName} · {evidence[0].quote}</small> : null;
          })}
        </div>;
      })}
      <button type="button" className="quiet" onClick={() => { const id = crypto.randomUUID(); dispatch({ type: 'add-person', side: role, record, id, kind: 'representativeIds' }); edit('party-person', id, 'personRelation', 'S/O'); }}>+ Add representative</button>
    </Section>;
  };
  return <PlacementRecord scope={role} id={record}><section className="panel party-record-card" data-record-id={record}>
    <div className="party-card-heading"><span className="record-heading-icon">{entity ? <Building2 size={21} aria-hidden="true" /> : <UserRound size={21} aria-hidden="true" />}</span><div><h2>{label || (role === 'executant' ? 'Executant' : 'Claimant')}</h2><p>{(partyType === 'Local Bodies' ? entityForm[role + 'LocalBodyName'] : entity ? entityForm[role + 'EntityName'] : resolved.values[fieldKey(role, record, role + 'Name')]) || ''}</p></div><span className="record-kind">{partyType}</span></div>
    {partyType !== 'Bank' && <div className="party-type-selector"><FieldGroup group={{ step, title: 'Party type', fields: GROUPS.flatMap(g => g.fields).filter(f => f.id === role + 'PartyType') }} form={{ [role + 'PartyType']: guardianCard ? guardianCapacity : partyType }} setField={(id, value) => onCapacityChange ? onCapacityChange(value) : edit(role, record, id, value)} /></div>}
    {relationshipFields}
    {partyType === 'Local Bodies' ? <Section title="Local body details">
      <FieldGroup group={{ step, title: 'Local body details', cols: 3, fields: entityFields }} form={entityForm} setField={(id, value) => edit(role, record, id, value)} />
      {shareFields}
    </Section> : entity ? <>
      <Section title={society ? 'Society / association details' : partyType === 'Company' ? 'Company details' : 'Firm / entity details'}>
        <ScopedSectionUpload label="entity particulars" busy={busy} onUpload={files => upload(files, { role, record }, ('entity:' + role + ':' + partyType) as ExtractionProfile)} />
        <SourceFeedback sources={sources.filter(s => !s.profile?.startsWith('authorization:'))} />
        <FieldGroup group={{ step, title: 'Organisation particulars', cols: 3, fields: entityFields.filter(f => !addressField(f.id)) }} form={entityForm} setField={(id, value) => edit(role, record, id, value)} />
        <FieldGroup afterField={id => id.endsWith('PinCode') ? shareFields : null} group={{ step, title: 'Office and communication addresses', cols: 3, fields: entityFields.filter(f => addressField(f.id) && f.id !== role + 'EntityCommunicationSame' && !(same && f.id === role + 'EntityCommunicationAddress')) }} form={entityForm} setField={(id, value) => edit(role, record, id, value)} />
        <label className="entity-same-address"><input type="checkbox" checked={same} onChange={e => edit(role, record, role + 'EntityCommunicationSame', e.target.checked ? 'Yes' : 'No')} /> Same as registered office address</label>
        <ScopedSectionUpload label="board resolution / authorization" busy={busy} onUpload={files => upload(files, { role, record }, ('authorization:' + role + ':' + partyType) as ExtractionProfile)} />
        <SourceFeedback sources={sources.filter(s => s.profile?.startsWith('authorization:'))} />
        {entityFields.map(f => { const key = fieldKey(role, record, f.id); return resolved.conflicts[key] ? <div className="notice" key={key}>Review {f.label}: {resolved.conflicts[key].map(c => <button className="quiet" type="button" key={c.id} onClick={() => choose(key, c.id)}>Use {c.value} — {c.sourceName}</button>)}</div> : null; })}
      </Section>
      {personList()}
    </> : <>
      <div className="party-identity-upload"><ScopedSectionUpload label="party identity" busy={busy} onUpload={onUpload} /><SourceFeedback sources={sources} /></div>
      {guardianCard && (role === 'executant' || partyValues.claimantWardName) && <FieldGroup group={{ step, title: 'Minor details', fields: ALL_FIELDS.filter(field => field.id.startsWith(role + 'Ward')) }} form={partyValues} setField={(id, value) => edit(role, record, id, value)} />}
      <RecordFieldGroup role={role} record={record} category={category} step={step} resolved={resolved} edit={edit} hidePartyType fallbackValues={{ [role + 'Relation']: partyValues[role + 'Relation'] || '' }} requireIdentityRelation={role === 'executant' && (state.saleDocument === 'gpa' || state.saleDocument === 'agpa')} afterField={id => id.endsWith('PinCode') ? shareFields : null} />
      {role === 'claimant' && minorParty && <Section title="Assigned guardians">
        {guardianOptions.map(party => {
          const assigned = linkedGuardians.includes(party.id);
          return <div key={party.id}>
            <label className="entity-same-address"><input type="checkbox" checked={assigned} onChange={event => {
              const ids = event.target.checked ? [...linkedGuardians, party.id] : linkedGuardians.filter(id => id !== party.id);
              edit(role, record, 'claimantGuardianIds', ids.join(','));
            }} />{party.values.claimantName || 'Unnamed guardian'}</label>
            {assigned && <FieldGroup group={{ step, title: 'Guardian relationship', fields: [guardianRelationshipField] }} form={party.values} setField={(id, value) => edit(role, party.id, id, value)} />}
          </div>;
        })}
        {linkedGuardians.length > 0 && <button type="button" className="quiet" onClick={() => edit(role, record, 'claimantGuardianIds', '')}>Clear assigned guardians</button>}
        <button type="button" className="quiet" onClick={() => {
          const id = crypto.randomUUID();
          dispatch({ type: 'add-party', role, record: id });
          edit(role, id, 'claimantPartyType', guardianCapacity);
          edit(role, record, 'claimantGuardianIds', [...linkedGuardians, id].join(','));
        }}>Add guardian</button>
      </Section>}
      {role === 'claimant' && guardianCard && <FieldGroup group={{ step, title: 'Guardian relationship', fields: [guardianRelationshipField] }} form={partyValues} setField={(id, value) => edit(role, record, id, value)} />}
      {(legacyMinor || (role === 'executant' && (minorParty || guardianCard))) && <Section title="Minor / guardian representation">
        {!guardianCard && <>
          <ScopedSectionUpload label="guardian Aadhaar / ID" busy={busy} onUpload={files => upload(files, { role, record }, ('guardian:' + role) as ExtractionProfile)} />
          {partyIdentityGroups({ step, title: 'Guardian details', cols: 3, fields: guardianIdentityFields }).map(group => <FieldGroup key={group.title} group={group}
            form={guardianDob ? { ...partyValues, [role + 'GuardianAge']: ageFrom(guardianDob) } : partyValues}
            setField={(id, value) => edit(role, record, id, value)} />)}
        </>}
        <FieldGroup group={{ step, title: 'Guardian relationship', fields: [guardianRelationshipField] }} form={partyValues} setField={(id, value) => edit(role, record, id, value)} />
        {role === 'executant' && <FieldGroup group={{ step, title: 'Court permission', fields: ALL_FIELDS.filter(field => field.id.startsWith(role + 'Court')) }} form={partyValues} setField={(id, value) => edit(role, record, id, value)} />}
      </Section>}
    </>}
    {onDelete && <IconButton label={`Delete ${label || role}`} onClick={onDelete} />}
  </section></PlacementRecord>;
}

/** Below the executant/claimant list: upload another ID to add a second (or third) party, or add one blank to type in by hand. */
function AddPartyRecord({ noun, onAdd }: { noun: string; onAdd: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return <FileDropZone className="add-document-row party-add-card">
    <span><Users size={17} aria-hidden="true" />Add another {noun.toLowerCase()}</span>
    <input ref={input} type="file" accept={ACCEPT} multiple hidden
      onChange={e => { const files = [...(e.target.files || [])]; onAdd(files); e.target.value = ''; }} />
    <button type="button" className="primary" onClick={() => input.current?.click()}>+ Upload document for another {noun.toLowerCase()}</button>
    <button className="quiet" onClick={() => onAdd([])}>Add blank {noun.toLowerCase()} instead</button>
  </FileDropZone>;
}

function PartyShareFields({ role, record, parties, schedules, shares, manual, dispatch }: {
  role: 'executant' | 'claimant'; record: string; parties: string[];
  schedules: ReturnType<typeof scheduleRecords>; shares: VendeeSharesBySchedule; manual: Draft['manual']; dispatch: React.Dispatch<Action>;
}) {
  const side = role === 'executant' ? 'Vendor' : 'Vendee';
  return <>{schedules.map((schedule, index) => {
    const value = shares[schedule.id]?.[record] || '';
    const cents = vendeeShareCents(value);
    const invalid = !!value.trim() && cents === null;
    const total = Number(schedule.values.extentSqYards?.replace(/,/g, ''));
    const computed = cents !== null && total > 0 && Number.isFinite(total)
      ? String(Number((total * cents / 10000).toFixed(4))) : '';
    const key = fieldKey(role, record, 'shareExtentSqYards:' + schedule.id);
    return <React.Fragment key={schedule.id}><label className="field">
      <span>Share percentage (%) {schedules.length > 1 ? '— Schedule ' + (index + 1) : '(optional)'}</span>
      <input placeholder="Enter percentage" type="text" inputMode="decimal" value={value}
        aria-label={'Schedule ' + (index + 1) + ' ' + side + ' ' + (parties.indexOf(record) + 1) + ' undivided share percent'}
        aria-invalid={invalid}
        onChange={event => dispatch(role === 'executant'
          ? { type: 'vendor-share', scheduleId: schedule.id, executantId: record, value: event.target.value }
          : { type: 'vendee-share', scheduleId: schedule.id, claimantId: record, value: event.target.value })} />
      <small>{invalid ? 'Enter a percentage greater than 0 and no more than 100, with up to two decimal places.' : role === 'executant' ? 'Leave blank to omit the share clause. For Sale with Undivided Share, complete Historical Joint Acquisition in Link Deed & Enclosures to print the original-purchase recitals.' : 'Leave blank to omit the share clause from the document.'}</small>
    </label>
    {cents !== null && <div className="field">
      <label>
        <span>Share extent (Sq. Yards){schedules.length > 1 ? ' — Schedule ' + (index + 1) : ''}</span>
        <input placeholder="Extent in sq. yards" type="number" min="0" step="any" value={manual[key] ?? computed}
          onChange={event => dispatch({ type: 'manual', key, value: event.target.value })} />
      </label>
      {manual[key] !== undefined && <button type="button" className="quiet"
        onClick={() => dispatch({ type: 'choose', key, candidateId: '' })}>Use calculated extent</button>}
    </div>}
    </React.Fragment>;
  })}</>;
}

/** The real template SCHEDULE OF PROPERTY paragraph, loaded live for one property record. */
function PreviewDetails({ className, summary, children }: { className: string; summary: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className={className} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{summary}</summary>
    {open && children}
  </details>;
}

function SchedulePreview({ merge, templateSource }: { merge: ScheduleMerge; templateSource: DeedTemplateSource }) {
  const [text, setText] = useState<string>('');
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setText(''); setError('');
    scheduleText(merge.variant, merge.values, merge.supportingRecords, merge.structureDetails, merge.vendeeShares, merge.vendorShares, templateSource).then(t => { if (live) setText(t); }, e => { if (live) setError(e.message || String(e)); });
    return () => { live = false; };
  }, [templateSource, merge.variant, JSON.stringify(merge.values), JSON.stringify(merge.supportingRecords), JSON.stringify(merge.structureDetails), JSON.stringify(merge.vendeeShares), JSON.stringify(merge.vendorShares)]);
  if (error) return <p style={{ color: C.gold, fontSize: 12 }}>{error}</p>;
  if (!text) return <p style={{ color: C.mutedSoft, fontSize: 12 }}>Loading the schedule paragraph…</p>;
  return <div className="schedule-text-preview" style={{ fontFamily: C.serif, fontSize: 13, lineHeight: 1.7, color: C.ink, whiteSpace: 'pre-wrap' }}>{text}</div>;
}

/** One compact, schedule-scoped type choice. It appears only until the type is
 * known; afterwards the user sees context, not the same question again. */
function ScheduleTypeControl({ scheduleNumber, category, stage, onChange, municipal = false, partition = false, editable = false }: { editable?: boolean; partition?: boolean; municipal?: boolean; scheduleNumber: number; category: string; stage: string; onChange: (category: string, stage?: string) => void }) {
  const [changing, setChanging] = useState(false);
  const helpId = React.useId();
  const options = [...CATEGORIES.filter(item => item.key !== 'Flat' && item.key !== 'Residential'), ...HOUSE_OPTIONS, ...FLAT_OPTIONS].filter(item => (!municipal || MUNICIPAL_GIFT_CATEGORIES.includes(item.key)) && (!partition || ['Vacant Plot', 'Open Place', 'Part open place', 'Demolished'].includes(item.key) || item.key.startsWith('Residential:') || item.key.startsWith('Flat:')));
  const choice = propertyChoice(category, stage);
  const selected = options.find(item => item.key === choice);
  if (selected && !changing && !editable) return <div className="add-document-row property-type-control" aria-label={`${partition ? 'Part' : 'Schedule'} ${scheduleNumber} property type`}>
    <span><b>{partition ? 'Part' : 'Schedule'} {scheduleNumber}</b> · {selected.label}</span>
    <button type="button" className="quiet" onClick={() => setChanging(true)}>Change type</button>
  </div>;
  return <div className="add-document-row property-type-control" aria-label={`${partition ? 'Part' : 'Schedule'} ${scheduleNumber} property type`}>
    <label className="field"><span>Property Type</span>
      <select aria-describedby={editable ? helpId : undefined} value={choice} onChange={event => { const option = [...HOUSE_OPTIONS, ...FLAT_OPTIONS].find(item => item.key === event.target.value); onChange(option ? (option.key.startsWith('Flat:') ? 'Flat' : 'Residential') : event.target.value, option?.stage); setChanging(false); }}>
        <option value="">Choose property type</option>
        {options.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
    </label>
    {editable ? <small id={helpId} className="setup-type-help">Changing type updates the applicable fields. Saved details are kept.</small> : selected && <span style={{ fontSize: 12, color: C.muted }}>Changing type may change the fields required for this schedule.</span>}
  </div>;
}

function setupPropertyTypeLabel(category: string, stage = ''): string {
  return [...HOUSE_OPTIONS, ...FLAT_OPTIONS].find(option => option.key === propertyChoice(category, stage))?.label
    || (category ? (CATEGORIES.find(option => option.key === category)?.label || category) + (['Flat', 'Residential'].includes(category) ? ' · Stage not selected' : '') : 'Property type not selected');
}

function ScheduleSwitcher({ records, activeId, onSelect, onReorder, describeTypes = false }: { describeTypes?: boolean; records: ReturnType<typeof scheduleRecords>; activeId: string; onSelect: (id: string) => void; onReorder?: (ids: string[]) => void }) {
  if (records.length < 2) return null;
  if (describeTypes) return <div className="setup-schedule-navigation">
    <div className="setup-schedule-chips" role="group" aria-label="Property schedules">{records.map((record, index) => <button key={record.id} type="button" className="setup-schedule-chip" aria-pressed={record.id === activeId} onClick={() => onSelect(record.id)}>
      <strong>{record.id === activeId && <span aria-hidden="true">✓ </span>}Schedule {index + 1}</strong><span>{setupPropertyTypeLabel(record.category, record.values[record.category === 'Flat' ? 'flatStage' : 'houseStage'])}</span>
    </button>)}</div>
    {onReorder && <details className="setup-manage"><summary>Manage schedules</summary><p>Move schedules up or down. The selected property stays selected.</p><ol>{records.map((record, index) => {
      const move = (offset: number) => { const ids = records.map(item => item.id); ids.splice(index, 1); ids.splice(index + offset, 0, record.id); onReorder(ids); };
      return <li key={record.id}><span>Schedule {index + 1} · {setupPropertyTypeLabel(record.category, record.values[record.category === 'Flat' ? 'flatStage' : 'houseStage'])}</span><div><button type="button" disabled={index === 0} aria-label={`Move Schedule ${index + 1} up`} onClick={() => move(-1)}>↑ Up</button><button type="button" disabled={index === records.length - 1} aria-label={`Move Schedule ${index + 1} down`} onClick={() => move(1)}>↓ Down</button></div></li>;
    })}</ol></details>}
  </div>;
  return <div className="add-document-row" aria-label="Property schedules">
    {records.map((record, index) => <div key={record.id}>{onReorder && <RecordMove scope="property" id={record.id} ids={records.map(item => item.id)} onChange={onReorder} />}<button type="button" className={record.id === activeId ? 'primary' : 'quiet'} aria-pressed={record.id === activeId} onClick={() => onSelect(record.id)}>
      Schedule {index + 1}{record.category && <> · {describeTypes ? setupPropertyTypeLabel(record.category, record.values[record.category === 'Flat' ? 'flatStage' : 'houseStage']) : record.category === 'Flat' ? flatLabel(record.values.flatStage) : record.category}</>}
    </button></div>)}
  </div>;
}

/** Native modal semantics provide focus containment and Escape; shared by setup and property details. */
function SetupDeleteDialog({ number, label, finalSchedule, onCancel, onDelete }: { number: number; label: string; finalSchedule: boolean; onCancel: () => void; onDelete: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const deleted = useRef(false);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    cancel.current?.focus();
    return () => { requestAnimationFrame(() => {
      const target = !deleted.current && previous?.isConnected ? previous : (document.querySelector<HTMLElement>('.setup-step .property-type-control select') || document.getElementById('workspace-main'));
      target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: 'center' });
    }); };
  }, []);
  return <dialog ref={dialog} className="download-warning-dialog setup-delete-dialog" aria-labelledby="setup-delete-title" aria-describedby="setup-delete-description" onCancel={event => { event.preventDefault(); onCancel(); }} onKeyDown={event => {
    if (event.key !== 'Tab') return;
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button');
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }}>
    <h2 id="setup-delete-title">Delete Schedule {number}?</h2><p>{label}</p>
    <p id="setup-delete-description">Its property details, linked documents and plan attachments will be removed. {finalSchedule ? 'This is the last schedule. A blank property schedule will remain so you can start again.' : 'Other schedules will be kept.'}</p>
    <div className="setup-dialog-actions"><button ref={cancel} type="button" onClick={onCancel}>Cancel</button><button className="setup-delete" type="button" onClick={() => { deleted.current = true; onDelete(); }}>Delete Schedule {number}</button></div>
  </dialog>;
}

/** Values which are visible in a source but did not pass automatic consensus
 * can only become deed data through an explicit drafter action. */
const RECONVEYANCE_HIDDEN_SCHEDULE_FIELDS = new Set([
  'taxesPerAnnum', 'annualRentalValue', 'tapConnectionNo', 'metersNo',
  ...PROPERTY_DIMENSIONS.fields.map(field => field.id),
]);

function ReviewQueue({ sources, record, edit, hiddenFields }: { sources: Source[]; record: string; edit: (role: Role, record: string, field: string, value: string) => void; hiddenFields?: ReadonlySet<string> }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const candidates = sources.flatMap(source => (source.result?.candidates || []).map(candidate => ({ source, candidate })))
    .filter(({ candidate }) => candidate.status === 'uncertain' && candidate.role === 'property' && !dismissed.includes(candidate.id) && !hiddenFields?.has(candidate.field));
  if (!candidates.length) return null;
  return <Section title="Review visible source details">

    {candidates.map(({ source, candidate }) => <div key={`${source.id}:${candidate.id}`} className="source" style={{ margin: '8px 0' }}>
      <strong>{ALL_FIELDS.find(field => field.id === candidate.field)?.label || candidate.field}: {candidate.value}</strong>
      <small> · {source.name}, page {candidate.page || 'source'}</small>
      <blockquote>{candidate.quote}</blockquote>
      <button type="button" className="quiet" onClick={() => edit('property', record, candidate.field, candidate.value)}>Use this value</button>{' '}
      <button type="button" className="quiet" onClick={() => edit('property', record, candidate.field, '')}>Edit / clear</button>{' '}
      <button type="button" className="quiet" onClick={() => setDismissed(ids => [...ids, candidate.id])}>Leave blank</button>
    </div>)}
  </Section>;
}

const SAVED_DEEDS_PAGE_SIZE = 10;
const savedDeedPages = accountStore<SavedDeed>('deed');

export default function WizardApp() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return localStorage.getItem('deedcraft-theme') === 'dark' ? 'dark' : 'light'; }
    catch { return 'light'; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('deedcraft-theme', theme); } catch { /* Storage may be disabled. */ }
  }, [theme]);
  const [draft, dispatch] = useReducer(draftReducer, undefined, newDraft);
  const [libraryView, setLibraryView] = useState(true);
  const [setupDeleteId, setSetupDeleteId] = useState<string | null>(null);
  const [deedSort, setDeedSort] = useState<'recent' | 'type'>('recent');
  const [deedPage, setDeedPage] = useState(0);
  const [libraryRevision, setLibraryRevision] = useState(0);
  const [matchingDeedCount, setMatchingDeedCount] = useState(0);
  const [savedDeedCount, setSavedDeedCount] = useState(0);
  const [libraryError, setLibraryError] = useState('');
  const [featuredDeed, setFeaturedDeed] = useState<SavedDeed>();
  const draftName = useRef<string | undefined>(undefined);
  const [deedSearch, setDeedSearch] = useState('');
  const [creatingDeed, setCreatingDeed] = useState(false);
  const accountAdmin = useContext(AccountAdminAccess);
  const accountMenu = useContext(DraftingAccountMenu);
  const [templatesView, setTemplatesView] = useState(() => accountAdmin && new URLSearchParams(location.search).get('templates') === '1');
  const [templateAdmin, setTemplateAdmin] = useState(false);
  useEffect(() => {
    let current = true;
    void templateRequest<{ authenticated: boolean }>('/session').then(result => {
      if (current) setTemplateAdmin(result.authenticated);
    }).catch(() => { if (current) setTemplateAdmin(false); });
    return () => { current = false; };
  }, [templatesView]);
  const [libraryTemplate, setLibraryTemplate] = useState<TemplatePin | null>(null);
  const [defaultTemplates, setDefaultTemplates] = useState<Record<string, TemplatePin>>({});
  const [templateLibraryError, setTemplateLibraryError] = useState('');
  const [generationManifest, setGenerationManifest] = useState<GenerationManifest | null>(null);
  const [extractingTemplateFields, setExtractingTemplateFields] = useState(false);
  const [templateFieldMessage, setTemplateFieldMessage] = useState('');
  const templateExtractionGeneration = useRef(0);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [savedDeeds, setSavedDeeds] = useState<SavedDeed[]>([]);
  const [storageError, setStorageError] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const backupInput = useRef<HTMLInputElement>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveLabel = { idle: 'No changes to save', saving: 'Saving…', saved: 'Saved', error: 'Save failed' }[saveStatus];
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveSequence = useRef(0);
  const skipRestoreSave = useRef(false);
  const pendingAutoSave = useRef<{ deed: SavedDeed; owner: string | undefined; timer: number } | null>(null);
  const autoSaveRunning = useRef(false);
  const stepHistory = useRef<number[]>([]);
  const [touchedFields, setTouchedFields] = useState<ReadonlySet<string>>(() => new Set());
  const [continuedSteps, setContinuedSteps] = useState<ReadonlySet<string>>(() => new Set());
  const touchField = (key: string) => setTouchedFields(previous => previous.has(key) ? previous : new Set(previous).add(key));
  const current = useRef(draft); current.current = draft;
  const controllers = useRef(new Map<string, AbortController>());
  const cache = useRef(new Map<string, Promise<SourceResult>>());
  const [uploadSteps, setUploadSteps] = useState<Record<string, ExtractStep[]>>({});
  const [activeUpload, setActiveUpload] = useState<{ id: string; label: string; names: string[] } | null>(null);
  const [pendingReviews, setPendingReviews] = useState<PendingReview[]>([]);
  // Record ids added via "Add another executant/claimant" before any evidence names them —
  // resolveDraft only lists a record once it has a value, so a freshly added blank/uploading
  // row would otherwise vanish from the step until its first field resolves.
  const [extraPartyRecords, setExtraPartyRecords] = useState<{ executant: string[]; claimant: string[] }>({ executant: [], claimant: [] });
  const [planDrafts, setPlanDrafts] = useState<Record<string, PlanDocument>>({});
  const [step13PlanDrafts, setStep13PlanDrafts] = useState<Record<string, GuidedPlanDocument>>({});
  const [step13PlanSelectedSvgs, setStep13PlanSelectedSvgs] = useState<Record<string, string>>({});
  const [referencePlanDrafts, setReferencePlanDrafts] = useState<Record<string, ReferencePlanDocument>>({});
  const [sourceFiles, setSourceFiles] = useState<Record<string, File[]>>({});
  const [selectedPlanSvgs, setSelectedPlanSvgs] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const [templateMode, setTemplateMode] = useState<'built-in' | 'custom'>('built-in');
  const [customTemplate, setCustomTemplate] = useState<Extract<DeedTemplateSource, { kind: 'custom' }> | null>(null);
  const [validatingTemplate, setValidatingTemplate] = useState(false);
  const templateInput = useRef<HTMLInputElement>(null);
  const templateValidationRevision = useRef(0);
  const [maskAadhaar, setMaskAadhaar] = useState(false);
  const [downloadRecovery, setDownloadRecovery] = useState<{
    draftId: string; revision: number; templateKey: string;
    title: string; issues: string[]; retry: () => void; proceed?: () => void; proceedLabel?: string;
  } | null>(null);
  const [planPdfErrors, setPlanPdfErrors] = useState<{ id?: string; message: string }[]>([]);
  const [downloadWarning, setDownloadWarning] = useState<{ kind: 'word' | 'telugu'; reasons: string[]; draftId: string; revision: number; templateKey: string } | null>(null);
  const dataDraftRef = useRef(draft);
  if (Object.keys(draft).some(key => key !== 'step' && draft[key as keyof Draft] !== dataDraftRef.current[key as keyof Draft])) {
    dataDraftRef.current = draft;
  }
  const dataDraft = dataDraftRef.current;
  const state = useMemo(() => appStateFor(dataDraft), [dataDraft]);
  const resolved = useMemo(() => resolveDraft(dataDraft), [dataDraft]);
  const [conflictKey, conflictCandidates] = Object.entries(resolved.conflicts)[0] || [];
  const [conflictValue, setConflictValue] = useState('');
  useEffect(() => { setConflictValue(conflictKey ? draft.manual[conflictKey] || '' : ''); }, [conflictKey, draft.manual]);
  const vendorNames = partyRecords(state, 'executant').map(p => partyDisplayName(p.values, 'executant')).filter(Boolean).join(' and ');
  const recitalReview = draft.instrumentId === 'sale' ? Object.entries(draft.linkPropertyRecords).map(([record, propertyId]) => {
    const option = resolved.values[fieldKey('link', record, 'linkOption')];
    const name = resolved.values[fieldKey('link', record, 'recitalPartyName')] || '';
    const fingerprint = JSON.stringify([name, vendorNames, propertyId, option,
      resolved.values[fieldKey('link', record, option === 'nala' ? 'nalaOrderNo' : option === 'houseTax' ? 'houseTaxReceiptNo' : 'linkDocNo')] || '']);
    const reviewed = resolved.values[fieldKey('link', record, 'recitalPartyReview')] === fingerprint;
    return { record, propertyId, option, name, fingerprint, reviewed, selection: resolved.values[fieldKey('link', record, 'recitalPartySelection')] || '' };
  }).find(item => ['linkDoc','nala','houseTax'].includes(item.option) && !item.reviewed
    && (item.name.trim().toLowerCase() !== vendorNames.trim().toLowerCase() || !!item.selection) && !!vendorNames
    && !!resolved.values[fieldKey('link', item.record, item.option === 'nala' ? 'nalaOrderNo' : item.option === 'houseTax' ? 'houseTaxReceiptNo' : 'linkDocNo')]) : undefined;
  const [recitalCustomName, setRecitalCustomName] = useState('');
  const confirmRecitalName = (value: string) => {
    if (!recitalReview || !value.trim()) return;
    dispatch({ type: 'manual', key: fieldKey('link', recitalReview.record, 'recitalPartySelection'), value: value.trim() });
    dispatch({ type: 'manual', key: fieldKey('link', recitalReview.record, 'recitalPartyReview'), value: recitalReview.fingerprint });
    setRecitalCustomName('');
  };
  const isPartition = draft.instrumentId === 'partition';
  const partitionCashActive = isPartition && (draft.partitionData?.schedules.find(schedule => schedule.id === draft.partitionData?.selectedScheduleId) || draft.partitionData?.schedules.find(schedule => schedule.partIds.includes(draft.activePropertyId)))?.allotmentType === 'cash';
  const isRelease = draft.instrumentId === 'release';
  const isReconveyance = draft.instrumentId === 'reconveyance';
  const municipalGift = isMunicipalGift(state);
  const agreementSaleGpa = draft.instrumentId === 'agreement_of_sale';
  const generalPoa = isGeneralPoa(draft.instrumentId, draft.variantId);
  const instrumentTitle = isPartition ? 'Partition Deed' : isRelease ? 'Release Deed' : isReconveyance ? 'Deed Of Reconvayance' : draft.instrumentId === 'power_of_attorney' ? 'General Power of Attorney' : agreementSaleGpa ? 'Agreement of Sale Cum GPA' : draft.instrumentId === 'gift' ? (municipalGift ? 'Municipal Gift' : 'Gift Settlement') : 'Sale Deed';
  const recordOptions = (role: Role) => {
    const ids = [...new Set(Object.keys(resolved.values).filter(k => k.startsWith(role + '|')).map(k => k.split('|')[1]))];
    return role === 'link' ? orderedEnclosureIds(ids, draft.linkPropertyRecords, draft.manual) : ids;
  };
  const workflowSteps = stepsFor(state.deedType);
  const step = draft.step;
  const feedbackStep = JSON.stringify([draft.id, step]);
  const followingStep = workflowSteps.find(item => item.id === adjacentWorkflowStep(state.deedType, step, 1));
  const displayedStep = workflowSteps.findIndex(item => item.id === step) + 1;

  const repayment = repaymentFor(state);
  const deedDefinition = definitionFor(draft.instrumentId);
  const deedRelease = releaseGate(draft.instrumentId, draft.variantId);
  const bankReconveyance = isBankReconveyance(state);
  const defaultPin = useMemo(() => defaultTemplateForDraft(draft, defaultTemplates, libraryTemplate, bankReconveyance), [draft.instrumentId, draft.variantId, defaultTemplates, libraryTemplate, bankReconveyance]);
  const defaultSource = useMemo<DeedTemplateSource>(() => defaultPin ? { kind: 'library', ...defaultPin } : BUILT_IN_TEMPLATE_SOURCE, [defaultPin]);
  const activeTemplateSource = templateMode === 'custom' && customTemplate ? customTemplate : defaultSource;
  const usesV7 = activeTemplateSource.kind === 'custom' ? !!activeTemplateSource.validation.saleOpenings : activeTemplateSource.kind === 'built-in' || !!activeTemplateSource.saleOpenings;
  const authorityErrors = isRelease ? [...releaseErrors(state), ...salePropertyErrors(state)] : isReconveyance ? reconveyanceErrors(state) : generalPoa ? [...poaRelationshipErrors(state), ...salePropertyErrors(state)] : agreementSaleGpa ? salePropertyErrors(state) : draft.instrumentId === 'gift' ? [...(!municipalGift && !giftRelationshipValues(state).Relationship ? ['Select the relationship of the Donee to the Donor.'] : []), ...salePropertyErrors(state), ...(municipalGift ? scheduleRecords(state).flatMap(record => MUNICIPAL_GIFT_CATEGORIES.includes(record.category) ? [] : ['Municipal Gift supports open place, plot, dismantled house and part open place only.']) : [])] : [...saleAuthorityErrors(state), ...(usesV7 ? salePropertyErrors(state) : []), ...(!usesV7 && (state.saleDocument === 'gpa' || state.saleDocument === 'agpa') ? ['Choose or upgrade to the v7 template for sale through GPA/AGPA.'] : [])];
  const generationReady = deedRelease.ready;
  const fieldContract = activeTemplateSource.kind === 'built-in' ? EMPTY_FIELD_CONTRACT : activeTemplateSource.fieldContract || EMPTY_FIELD_CONTRACT;
  const templateFieldState = useMemo(() => ({ ...state,
    additionalExecutants: [...state.additionalExecutants, ...extraPartyRecords.executant.filter(id => !state.additionalExecutants.some(record => record.id === id)).map(id => ({ id, values: {}, docNames: [] }))],
    additionalClaimants: [...state.additionalClaimants, ...extraPartyRecords.claimant.filter(id => !state.additionalClaimants.some(record => record.id === id)).map(id => ({ id, values: {}, docNames: [] }))],
  }), [state, extraPartyRecords]);
  const templateFieldResolution = useMemo(() => resolveTemplateFieldData(dataDraft, templateFieldState, fieldContract), [dataDraft, templateFieldState, fieldContract]);
  const uploadPending = draft.sources.some(source => source.status === 'reading' || source.status === 'queued');
  // The view model is read-only here. Edits go through the draft reducer.
  const vm = useMemo(() => buildViewModel(state, () => {}, templateFieldResolution.instances, uploadPending
    ? [{ id: 'pending-uploads', label: 'Document verification', reason: 'Wait for all uploads to finish verification.', source: 'Uploaded documents', step: 1 }]
    : []), [state, templateFieldResolution, uploadPending]);
  const notices = vm.generationBlockers;
  const templateFieldErrors = templateFieldResolution.instances.filter(instance => instance.error).map(instance => `${instance.record.label}: ${instance.error}`);
  const templateReady = templateMode === 'built-in' || !!customTemplate?.validation.valid;
  const templateKey = `${draft.instrumentId}:${draft.variantId}:${DEED_PRESERVATION_VERSION}:${activeTemplateSource.kind === 'custom' ? `custom:${activeTemplateSource.hash}:${canonicalContract(fieldContract)}` : activeTemplateSource.kind === 'library' ? `library:${activeTemplateSource.versionId}:${activeTemplateSource.packageHash || activeTemplateSource.hash}` : 'built-in'}`;
  const activeTemplateKeyRef = useRef(templateKey); activeTemplateKeyRef.current = templateKey;
  useEffect(() => { templateExtractionGeneration.current++; setExtractingTemplateFields(false); setTemplateFieldMessage(''); }, [templateKey, draft.id]);
  const hasStarted = draft.revision > 0 || !!libraryTemplate || !!customTemplate || templateMode === 'custom'
    || !!Object.keys(step13PlanDrafts).length || !!Object.keys(planDrafts).length || !!Object.keys(referencePlanDrafts).length
    || !!Object.keys(selectedPlanSvgs).length;
  const snapshot = (): SavedDeed => ({
    id: draft.id,
    name: draftName.current,
    updatedAt: new Date().toISOString(),
    claimantNames: [...new Set(partyRecords(state, 'claimant').map(p => partyDisplayName(p.values, 'claimant')).filter(Boolean))],
    deedType: deedDefinition.label,
    draft,
    sourceFiles: Object.fromEntries(Object.entries(sourceFiles).filter(([id]) => draft.sources.some(source => source.id === id))),
    planDrafts, referencePlanDrafts, step13PlanDrafts, step13PlanSelectedSvgs, selectedPlanSvgs, extraPartyRecords,
    templateMode, customTemplate, libraryTemplate: defaultPin || null,
    generationManifest,
  });
  const persist = (deed: SavedDeed, owner = session?.user.id): Promise<void> => {
    const sequence = ++saveSequence.current;
    setSaveStatus('saving');
    const task = saveQueue.current.catch(() => {}).then(() => saveDeed(deed, owner));
    saveQueue.current = task;
    return task.then(() => {
      if (libraryView) setLibraryRevision(value => value + 1);
      if (sequence === saveSequence.current && !pendingAutoSave.current) { setSaveStatus('saved'); setStorageError(''); }
    }).catch(error => {
      if (sequence === saveSequence.current && !pendingAutoSave.current) {
        setSaveStatus('error');
        setStorageError(`This deed was not saved: ${error?.message || String(error)}`);
      }
      throw error;
    });
  };
  useEffect(() => {
    if (!libraryView || templatesView) {
      setLoadingLibrary(false);
      return;
    }
    const request = new AbortController();
    const search = deedSearch.trim();
    const firstRecentPage = deedPage === 0 && deedSort === 'recent' && !search;
    setLoadingLibrary(true);
    setLibraryError('');
    const timer = window.setTimeout(async () => {
      try {
        const page = savedDeedPages.listPage(deedPage * SAVED_DEEDS_PAGE_SIZE, SAVED_DEEDS_PAGE_SIZE, deedSort, search, request.signal);
        const [result, recent] = await Promise.all([
          page,
          firstRecentPage ? page : savedDeedPages.listPage(0, 1, 'recent', '', request.signal),
        ]);
        if (request.signal.aborted) return;
        if (!result.items.length && deedPage > 0) {
          const lastPage = result.total ? Math.ceil(result.total / SAVED_DEEDS_PAGE_SIZE) - 1 : deedPage - 1;
          setDeedPage(Math.min(deedPage - 1, lastPage));
          return;
        }
        setSavedDeeds(result.items);
        setMatchingDeedCount(result.total);
        setSavedDeedCount(recent.total);
        setFeaturedDeed(recent.items[0]);
      } catch (error) {
        if (!request.signal.aborted) setLibraryError(`Saved deeds could not be loaded: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        if (!request.signal.aborted) setLoadingLibrary(false);
      }
    }, search ? 200 : 0);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [libraryView, templatesView, deedPage, deedSort, deedSearch, libraryRevision]);
  function flushAutoSave() {
    const pending = pendingAutoSave.current;
    if (!pending || autoSaveRunning.current) return;
    pendingAutoSave.current = null;
    window.clearTimeout(pending.timer);
    autoSaveRunning.current = true;
    if (!pending.owner || pending.owner !== session?.user.id) { autoSaveRunning.current = false; return; }
    void persist(pending.deed, pending.owner).catch(() => {}).finally(() => {
      autoSaveRunning.current = false;
      if (pendingAutoSave.current?.timer === 0) flushAutoSave();
    });
  }
  useEffect(() => {
    const flushWhenHidden = () => {
      const pending = pendingAutoSave.current;
      if (!pending || document.visibilityState !== 'hidden') return;
      window.clearTimeout(pending.timer);
      pending.timer = 0;
      flushAutoSave();
    };
    document.addEventListener('visibilitychange', flushWhenHidden);
    return () => document.removeEventListener('visibilitychange', flushWhenHidden);
  }, []);
  useEffect(() => {
    if (skipRestoreSave.current) { skipRestoreSave.current = false; return; }
    if (loadingLibrary || libraryView || !hasStarted) return;
    window.clearTimeout(pendingAutoSave.current?.timer);
    const pending = { deed: snapshot(), owner: session?.user.id, timer: window.setTimeout(() => {
      pending.timer = 0;
      flushAutoSave();
    }, 450) };
    pendingAutoSave.current = pending;
    setSaveStatus('saving');
  }, [loadingLibrary, libraryView, draft, sourceFiles, planDrafts, referencePlanDrafts, step13PlanDrafts, step13PlanSelectedSvgs, selectedPlanSvgs, extraPartyRecords, templateMode, customTemplate, templateKey, generationManifest]);
  const templateRefresh = useRef(0);
  async function refreshPublishedTemplate() {
    const request = ++templateRefresh.current;
    try {
      const listing = await listTemplates();
      if (request !== templateRefresh.current) return;
      requireCurrentDeedRules(listing);
      setDefaultTemplates(Object.fromEntries(Object.entries(listing.active).flatMap(([family, id]) => {
        const revision = listing.versions.find(item => item.id === id && item.publishedAt && libraryFamilyFor(item.instrumentId, item.variantId) === family);
        return revision ? [[family, pinFor(revision)]] : [];
      })));
      setTemplateLibraryError('');
    } catch (error: any) { if (request === templateRefresh.current) setTemplateLibraryError(error.message); }
  }
  useEffect(() => {
    void refreshPublishedTemplate();
    const refresh = () => { void refreshPublishedTemplate(); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  useEffect(() => {
    if (templateMode !== 'built-in' || !defaultPin || !libraryTemplate || !templateIsEarlier(libraryTemplate, defaultPin)) return;
    setLibraryTemplate(defaultPin);
    setGenerationManifest(null);
  }, [defaultPin, templateMode, libraryTemplate]);
  const openStep = (s: number) => {
    dispatch({ type: 'step', step: s });
    requestAnimationFrame(() => {
      document.getElementById('workspace-title')?.focus({ preventScroll: true });
      document.getElementById('workspace-main')?.scrollTo({ top: 0, behavior: 'instant' });
    });
  };
  const goto = (next: number) => {
    if (next === step) return;
    stepHistory.current.push(step);
    openStep(next);
  };
  const goBack = () => {
    const history = stepHistory.current;
    while (history.length) {
      const previous = history.pop()!;
      if (previous === step) continue;
      if (previous === -1 || workflowSteps.some(item => item.id === previous)) {
        openStep(previous);
        return;
      }
    }
    void showLibrary();
  };
  const focusEntry = (destination: number, selector: string, propertyId?: string) => {
    if (propertyId) {
      const partitionSchedule = draft.partitionData?.schedules.find(schedule =>
        schedule.allotmentType === 'property' && schedule.partIds.includes(propertyId));
      if (partitionSchedule && partitionSchedule.id !== draft.partitionData?.selectedScheduleId) {
        dispatch({ type: 'partition-select-schedule', id: partitionSchedule.id });
      }
      dispatch({ type: 'active-property', id: propertyId });
    }
    goto(destination);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const fields = document.querySelectorAll<HTMLElement>(selector);
      const field = fields.length === 1 ? fields[0] : undefined;
      const disclosure = field?.closest('.link-record')?.querySelector<HTMLButtonElement>('.document-card-toggle[aria-expanded="false"]');
      if (disclosure) flushSync(() => disclosure.click());
      for (let parent = field?.parentElement; parent; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      }
      const target = field?.getClientRects().length ? field : document.getElementById('workspace-title');
      target?.scrollIntoView({ block: 'center' });
      target?.focus({ preventScroll: true });
    }));
  };
  const editableField = ' :is(input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]))';
  const gotoTemplateField = (instance: TemplateFieldInstance) => {
    focusEntry(placementStepIndex(instance.field.placement) ?? 0,
      `[data-template-field="${CSS.escape(instance.field.id)}"][data-template-record="${CSS.escape(instance.record.scope + ':' + instance.record.id)}"]${editableField}`,
      instance.record.scope === 'property' ? instance.record.id : undefined);
  };
  const issueTemplateField = (issue: MissingDetail) => issue.id.startsWith('template:') && templateFieldResolution.instances
    .find(instance => issue.id === `template:${instance.field.id}:${instance.record.scope}:${instance.record.id}`);
  const canNavigateIssue = (issue: MissingDetail) => !!(issueTemplateField(issue) || issue.target);
  const gotoIssue = (issue: MissingDetail) => {
    const instance = issueTemplateField(issue);
    if (instance) return gotoTemplateField(instance);
    if (!issue.target) return;
    const { fieldId, recordId, propertyId } = issue.target;
    const scope = recordId ? `[data-record-id="${CSS.escape(recordId)}"] ` : '';
    focusEntry(issue.step, `${scope}[data-deed-field="${CSS.escape(fieldId)}"]${editableField}`, propertyId);
  };
  const deedPageCount = Math.ceil(matchingDeedCount / SAVED_DEEDS_PAGE_SIZE);
  const featuredProgress = libraryView && featuredDeed ? buildViewModel(appStateFor(featuredDeed.draft), () => {}).pct : 0;
  const nextStep = workflowSteps.find(s => s.id <= 8 && !vm.doneIds.includes(s.id)) || STEPS[8];
  const edit = (role: Role, record: string, field: string, value: string) => {
    if (role === 'property' && ['consid', 'stampPaperMargin', 'stampPaperCount', 'stampValue'].includes(field)) record = 'transaction';
    if (field === 'stampPaperCount' && value && !/^\d{1,3}$/.test(value)) return;
    const sro = resolveSroSelection(field, value);
    if (sro) {
      dispatch({ type: 'manual', key: fieldKey(role, record, sro.nameField), value: sro.name });
      dispatch({ type: 'manual', key: fieldKey(role, record, sro.codeField), value: sro.code });
      return;
    }
    value = normalizePropertyPlaceName(field, value, true);
    value = uppercasePartyIdentity(field, value, true);
    // Extent (Sq. Meters) and NALA's square-yard equivalent are computed live
    // for display (see RecordFieldGroup/LinkRecordCard) straight from their
    // source figure, whichever way it arrived — no mirrored write needed here.
    if (role === 'property' || role === 'executant' || role === 'claimant') {
      setSelectedPlanSvgs(old => {
        if (role !== 'property') return {};
        const next = { ...old }; delete next[record]; return next;
      });
    }
    dispatch({ type: 'manual', key: fieldKey(role, record, field), value });
  };

  useEffect(() => () => { controllers.current.forEach(c => c.abort()); }, []);
  const previousSourceIds = useRef(new Set<string>());
  useEffect(() => {
    const retained = new Set(draft.sources.map(source => source.id));
    for (const id of previousSourceIds.current) {
      if (!retained.has(id)) controllers.current.get(id)?.abort();
    }
    previousSourceIds.current = retained;
  }, [draft.sources]);

  /** Reads one ordered source bundle, binding it to one record so it never spills into another. */
  async function runUpload(files: File[], assignment?: { role: Role; record: string; propertyRecord?: string }, profile: ExtractionProfile = 'general', retry?: Source) {
    if (!files.length) return;
    const templateKeyAtUpload = activeTemplateKeyRef.current;
    const sourceId = retry?.id || crypto.randomUUID();
    const sourceRevision = retry ? retry.revision + 1 : 0;
    if (!retry) setSourceFiles(old => ({ ...old, [sourceId]: files }));
    const draftId = current.current.id;
    controllers.current.get(sourceId)?.abort();
    const controller = new AbortController(); controllers.current.set(sourceId, controller);
    const option = profile.startsWith('phase1:') ? LINK_OPTIONS.find(item => item.id === profile.slice('phase1:'.length)) : undefined;
    if (retry) setPendingReviews(queue => queue.filter(item => !item.id.startsWith(sourceId + ':')));
    setActiveUpload({
      id: sourceId,
      label: option?.label || (assignment?.role === 'executant' ? 'Executant ID' : assignment?.role === 'claimant' ? 'Claimant ID' : 'Document'),
      names: files.map(file => file.name),
    });
    const valid = () => !controller.signal.aborted && current.current.id === draftId && (assignment?.role !== 'party-person' || Object.values(current.current.partyPeople || {}).some(p => [...p.representativeIds, ...p.memberIds].includes(assignment.record)));
    const job = (patch: any) => dispatch({ type: 'job', draftId, sourceId, sourceRevision, patch });
    const name = files.map(file => file.name).join(' · ');
    if (retry) {
      dispatch({ type: 'replace', id: sourceId, name });
      job({ hash: retry.hash, ...(retry.result ? { result: retry.result } : {}) });
    } else {
      dispatch({ type: 'add', source: { id: sourceId, revision: sourceRevision, name, hash: '', status: 'queued', assignment, profile } });
    }
    setUploadSteps(s => ({ ...s, [sourceId]: [] }));
    const started = performance.now();
    try {
      await fileQueue.run(async () => {
        if (!valid()) return;
        job({ status: 'reading' });
        const hash = await fileHash(files);
        if (!valid()) return;
        if (retry?.hash && retry.hash !== hash) {
          job({ hash: retry.hash });
          throw new Error('This does not match the original upload. Reattach the original file to retry reading it.');
        }
        if (retry) setSourceFiles(old => ({ ...old, [sourceId]: files }));
        job({ hash });
        const reconveyance = current.current.instrumentId === 'reconveyance';
        const key = JSON.stringify([draftId, hash, EXTRACTION_VERSION, profile, reconveyance, files.map(file => file.name)]);
        let result: SourceResult;
        const report: Parameters<typeof extractUpload>[2] = event => {
            if (!valid()) return;
            // Link-deed page 1/2 verification is the foreground task. Once
            // it settles, the property-page workers keep running without a
            // modal blocking the drafter in Step 2.
            if (typeof event !== 'string' && profile === 'phase1:linkDoc' && event.id === 'step2' && (event.state === 'done' || event.state === 'review')) {
              setActiveUpload(active => active?.id === sourceId ? null : active);
            }
            setUploadSteps(s => {
              const steps = s[sourceId] || [];
              if (typeof event === 'string') return { ...s, [sourceId]: [...steps, { title: event, state: 'running' as const }] };
              const index = steps.findIndex(step => step.id === event.id);
              return { ...s, [sourceId]: index < 0 ? [...steps, event] : steps.map((step,i) => i === index ? event : step) };
            });
        };
        if (cache.current.has(key)) result = await cache.current.get(key)!;
        else {
          result = await extractUpload(files, controller.signal, report, result => { if (valid()) job({ result }); }, profile);
        }
        if (valid()) {
          if (result.candidates.length > 0 && result.candidates.every(c => c.status === 'accepted') && result.notes.length === 0) cache.current.set(key, Promise.resolve(result));
          setUploadSteps(s => ({ ...s, [sourceId]: (s[sourceId] || []).map(step => step.state === 'running' ? { ...step, state: 'done' as const } : step) }));
          job({ status: 'done', result, durationMs: performance.now() - started, error: undefined });
          const uncertain = result.candidates.filter(candidate => candidate.status === 'uncertain');
          if (uncertain.length) setPendingReviews(queue => [...queue, ...uncertain.map(candidate => ({
            id: `${sourceId}:${candidate.id}`, sourceName: files.map(file => file.name).join(' · '), assignment, candidate,
          }))]);
          const scope = assignment?.role === 'link' ? 'property' : assignment?.role;
          const recordId = assignment?.role === 'link' ? assignment.propertyRecord || 'primary' : assignment?.record;
          requestAnimationFrame(() => {
            if (!valid() || activeTemplateKeyRef.current !== templateKeyAtUpload || !current.current.sources.some(source => source.id === sourceId && source.status === 'done')) return;
            const latest = resolveTemplateFieldData(current.current, appStateFor(current.current), fieldContract);
            const customRecord = latest.data.records.find(record => record.scope === scope && (record.id === recordId || record.sourceRecordId === recordId));
            if (customRecord && latest.instances.some(instance => instance.record.scope === customRecord.scope && instance.record.id === customRecord.id && instance.field.extractionEnabled)) void runTemplateExtraction(files, customRecord, { id: sourceId, revision: sourceRevision } as Source);
          });
        }
      }, controller.signal);
    } catch (error: any) {
      if (valid()) {
        setUploadSteps(s=>({...s,[sourceId]:(s[sourceId]||[]).map(step=>step.state==='running'||step.state==='queued'?{...step,state:'error' as const}:step)}));
        const message = error.message || 'This upload could not be read.';
        job({ status: 'error', error: message });
      }
    } finally {
      if (controllers.current.get(sourceId) === controller) controllers.current.delete(sourceId);
    }
  }
  function retryUpload(source: Source) {
    const files = sourceFiles[source.id];
    if (!files?.length) { setMessage('The original upload is unavailable. Please upload the file again.'); return; }
    if (source.assignment?.role === 'link') {
      void runUpload(files, source.assignment, (source.profile || 'general') as ExtractionProfile, source);
      return;
    }
    controllers.current.get(source.id)?.abort();
    dispatch({ type: 'remove', id: source.id });
    setSourceFiles(old => { const next = { ...old }; delete next[source.id]; return next; });
    void runUpload(files, source.assignment, (source.profile || 'general') as ExtractionProfile);
  }
  const uploadFor = (role: Role, record: string, profile?: ExtractionProfile, propertyRecord = activePropertyId) => (files: File[]) => {
    const scoped = profile || (role === 'executant' ? 'party:executant' : role === 'claimant' ? 'party:claimant' : 'general');
    if (scoped === 'phase1:linkDoc' || scoped === 'jurisdiction' || scoped === 'property-schedule'
      || scoped.startsWith('party:') || scoped.startsWith('guardian:') || scoped === 'party-person') {
      void runUpload(files, { role, record, ...(role === 'link' ? { propertyRecord } : {}) }, scoped);
    } else {
      for (const file of files) void runUpload([file], { role, record, ...(role === 'link' ? { propertyRecord } : {}) }, scoped);
    }
  };
  async function runTemplateExtraction(files: File[], record: TemplateRecord, existingSource?: Source) {
    const fields = resolveTemplateFieldData(current.current, appStateFor(current.current), fieldContract).instances.filter(instance => instance.record.scope === record.scope && instance.record.id === record.id && instance.field.extractionEnabled).map(instance => instance.field);
    if (!files.length || !fields.length) return;
    const sourceId = crypto.randomUUID(); const draftId = current.current.id; const key = activeTemplateKeyRef.current; const generation = templateExtractionGeneration.current;
    const controller = new AbortController(); controllers.current.set(sourceId, controller);
    const valid = () => !controller.signal.aborted && current.current.id === draftId && activeTemplateKeyRef.current === key && generation === templateExtractionGeneration.current && current.current.sources.some(source => source.id === sourceId) && (!existingSource || current.current.sources.some(source => source.id === existingSource.id && source.revision === existingSource.revision)) && (record.scope === 'transaction' || record.scope === 'property' ? record.scope === 'transaction' || ['primary', ...current.current.propertyIds].includes(record.id) || Object.keys(resolveDraft(current.current).values).some(value => value.startsWith('property|' + record.id + '|')) : templateRecords(appStateFor(current.current)).some(item => item.scope === record.scope && item.id === record.id && (item.sourceRecordId || item.id) === (record.sourceRecordId || record.id)));
    setSourceFiles(old => ({ ...old, [sourceId]: files }));
    dispatch({ type: 'add', source: { id: sourceId, revision: 0, name: files.map(file => file.name).join(' · '), hash: '', status: 'reading', profile: 'template-fields', templateCandidates: [], templateParent: existingSource ? { id: existingSource.id, revision: existingSource.revision } : undefined } });
    setExtractingTemplateFields(true); setTemplateFieldMessage('Reading additional template fields…');
    try {
      const hash = await fileHash(files);
      const candidates = await fileQueue.run(() => extractTemplateFields(files, fields, { id: record.id, label: record.label }, controller.signal, message => { if (valid()) setTemplateFieldMessage(message); }));
      const original = existingSource && current.current.sources.find(source => source.id === existingSource.id);
      if (original?.profile === 'phase1:linkDoc') for (const candidate of candidates) {
        if (fields.find(field => field.id === candidate.fieldId)?.evidenceContext === 'current') { candidate.historical = true; candidate.issue = 'A prior title deed cannot establish this current fact. Enter the current value or upload current evidence.'; }
      }
      if (valid()) { dispatch({ type: 'job', draftId, sourceId, sourceRevision: 0, patch: { status: 'done', hash, templateCandidates: candidates } }); setTemplateFieldMessage(candidates.length ? `${candidates.length} proposed values need your review.` : 'No supported additional values were found. Enter them manually or upload clearer evidence.'); }
      else dispatch({ type: 'remove', id: sourceId });
    } catch (error: any) { if (valid()) { dispatch({ type: 'job', draftId, sourceId, sourceRevision: 0, patch: { status: 'error', error: error.message } }); setTemplateFieldMessage(`Additional-field extraction failed: ${error.message}. Retry or enter values manually.`); } }
    finally { controllers.current.delete(sourceId); if (generation === templateExtractionGeneration.current) setExtractingTemplateFields(false); }
  }
  async function readSavedTemplateFields() {
    const generation = templateExtractionGeneration.current;
    const sources = draft.sources.filter(source => source.profile !== 'template-fields' && sourceFiles[source.id]?.length);
    if (!sources.length) { setTemplateFieldMessage('No original documents are saved with this draft. Upload evidence using the additional-fields section.'); return; }
    for (const source of sources) for (const record of templateFieldResolution.data.records) {
      if (generation !== templateExtractionGeneration.current) return;
      const permitted = record.scope === 'transaction' ? true : record.scope === 'property' ? source.assignment?.record === record.id && source.assignment.role === 'property' || source.assignment?.propertyRecord === record.id : source.assignment?.role === record.scope && source.assignment.record === (record.sourceRecordId || record.id);
      if (permitted) await runTemplateExtraction(sourceFiles[source.id], record, source);
    }
  }
  function cancelTemplateExtraction() {
    templateExtractionGeneration.current++;
    for (const source of current.current.sources.filter(source => source.profile === 'template-fields' && source.status === 'reading')) {
      controllers.current.get(source.id)?.abort();
      dispatch({ type: 'job', draftId: current.current.id, sourceId: source.id, sourceRevision: source.revision, patch: { status: 'error', error: 'Additional-field read cancelled.' } });
    }
    setExtractingTemplateFields(false); setTemplateFieldMessage('Additional-field read cancelled.');
  }
  const sourceBusyFor = (role: Role, record: string) => draft.sources.find(s => s.assignment?.role === role && s.assignment?.record === record && (s.status === 'reading' || s.status === 'queued'));
  const linkStageStatus = (stageId: string, propertyRecord = activePropertyId): LinkStageStatus => {
    const states = draft.sources
      .filter(source => source.assignment?.role === 'link' && (source.assignment.propertyRecord || 'primary') === propertyRecord)
      .map(source => (uploadSteps[source.id] || []).find(stage => stage.id === stageId)?.state)
      .filter((state): state is ExtractStep['state'] => !!state);
    if (!states.length) return null;
    if (states.some(state => state === 'running' || state === 'queued')) return 'loading';
    if (states.some(state => state === 'error')) return 'error';
    if (states.some(state => state === 'review')) return 'review';
    return 'done';
  };
  /** Adding a document always creates a separate, property-scoped record. */
  const addLinkDocument = (optionId: string) => {
    const record = crypto.randomUUID();
    dispatch({ type: 'link-property', record, propertyId: activePropertyId });
    edit('link', record, 'linkOption', optionId);
    return record;
  };
  /** Every executant/claimant record worth a card: those resolved from evidence/manual entry (or 'primary' when there are none yet), plus any just added and still waiting on their first upload. */
  const partyRecordIds = (role: 'executant' | 'claimant') => {
    const existing = recordOptions(role);
    const base = existing.includes('primary') ? ['primary', ...existing.filter(record => record !== 'primary')] : existing.length ? existing : ['primary'];
    return inRecordOrder([...base, ...extraPartyRecords[role].filter(r => !base.includes(r))], draft.recordOrder?.[role], id => id);
  };
  /** The files selected together on this control describe one new party. */
  const addPartyRecord = (role: 'executant' | 'claimant') => (files: File[]) => {
    // Persist even untouched blank cards so numbering and share checks use the
    // same parties as the UI, including after a draft is reopened.
    if (!recordOptions(role).length) dispatch({ type: 'add-party', role, record: 'primary' });
    const record = crypto.randomUUID();
    dispatch({ type: 'add-party', role, record });
    setExtraPartyRecords(s => ({ ...s, [role]: [...s[role], record] }));
    if (files.length) void runUpload(files, { role, record }, role === 'executant' ? 'party:executant' : 'party:claimant');
  };
  const clearPartyRecord = (role: 'executant' | 'claimant', record: string) => {
    const values = Object.fromEntries(Object.entries(resolved.values)
      .filter(([key]) => key.startsWith(`${role}|${record}|`)).map(([key, value]) => [key.split('|')[2], value]));
    const name = partyDisplayName(values, role).trim();
    const label = isPartition ? 'partitioner' : role;
    const consequences = isPartition ? ' Their schedule and all its property parts will be removed.' : '';
    if (!window.confirm(`Remove ${label} ${name || 'with no name entered'}?${consequences}`)) return;
    dispatch({ type: 'remove-party', role, record });
    setExtraPartyRecords(s => ({ ...s, [role]: s[role].filter(r => r !== record) }));
  };

  const activeSource = activeUpload ? draft.sources.find(source => source.id === activeUpload.id) : undefined;
  const activeSteps: ProgressStep[] = (activeUpload ? uploadSteps[activeUpload.id] : []).map(step => ({
    title: step.title,
    state: step.state === 'done' || step.state === 'review' ? 'done' : step.state === 'running' ? 'running' : 'pending',
    filled: step.state === 'done' ? activeSource?.result?.candidates.filter(candidate => candidate.status === 'accepted').length : undefined,
  }));
  const activeResult = activeSource?.status === 'done'
    ? `${activeSource.result?.candidates.filter(candidate => candidate.status === 'accepted').length || 0} verified detail${(activeSource.result?.candidates.filter(candidate => candidate.status === 'accepted').length || 0) === 1 ? '' : 's'} filled`
    : '';
  const cancelActiveUpload = () => {
    if (!activeUpload || !activeSource) return;
    controllers.current.get(activeUpload.id)?.abort();
    dispatch({ type: 'job', draftId: draft.id, sourceId: activeSource.id, sourceRevision: activeSource.revision, patch: { status: 'error', error: 'Reading cancelled.' } });
    setUploadSteps(steps => ({ ...steps, [activeUpload.id]: (steps[activeUpload.id] || []).map(step => step.state === 'running' || step.state === 'queued' ? { ...step, state: 'error' } : step) }));
  };

  useEffect(() => { setMessage(''); }, [draft.id, draft.revision]);
  useEffect(() => { setPlanPdfErrors([]); }, [draft.id]);
  useEffect(() => { setMaskAadhaar(false); }, [draft.id]);
  const selectedPlanDraftId = useRef(draft.id);
  const scopedRemoval = useRef<string | null>(null);
  useEffect(() => {
    if (selectedPlanDraftId.current !== draft.id) { selectedPlanDraftId.current = draft.id; return; }
    // The removal handlers scope cleanup to the deleted record. Guided plans
    // still follow the existing seed comparison for changes to retained property facts.
    if (scopedRemoval.current === draft.id) { scopedRemoval.current = null; return; }
    setSelectedPlanSvgs({});
  }, [draft.id, draft.manual, draft.sources, draft.propertyIds, draft.structureDetailsBySchedule, draft.instrumentId, draft.variantId]);

  function clearTransient() {
    stepHistory.current = [];
    scopedRemoval.current = null;
    controllers.current.forEach(c => c.abort()); controllers.current.clear(); cache.current.clear();
    setUploadSteps({}); setActiveUpload(null); setMessage(''); setExtraPartyRecords({ executant: [], claimant: [] });
    setPendingReviews([]); setStep13PlanDrafts({}); setStep13PlanSelectedSvgs({}); setPlanDrafts({}); setReferencePlanDrafts({}); setSelectedPlanSvgs({}); setSourceFiles({});
    templateValidationRevision.current++; if (templateInput.current) templateInput.current.value = '';
    setTemplateMode('built-in'); setCustomTemplate(null); setValidatingTemplate(false);
    setLibraryTemplate(null); setGenerationManifest(null);
    templateExtractionGeneration.current++; setExtractingTemplateFields(false); setTemplateFieldMessage('');
  }

  async function saveBeforeSwitch(): Promise<boolean> {
    if (libraryView || !hasStarted) return true;
    window.clearTimeout(pendingAutoSave.current?.timer);
    pendingAutoSave.current = null;
    try { await persist(snapshot()); return true; }
    catch { return false; }
  }

  async function createDeed() {
    if (creatingDeed) return;
    setCreatingDeed(true);
    try {
      if (!await saveBeforeSwitch()) return;
      clearTransient();
      setSaveStatus('idle');
      setStorageError('');
      const nextDraft = newDraft();
      draftName.current = undefined;
      setLibraryTemplate(defaultTemplateForDraft(nextDraft, defaultTemplates) || null);
      dispatch({ type: 'load', draft: nextDraft });
      setTemplatesView(false); setLibraryView(false);
      void refreshPublishedTemplate();
    } catch (error: any) { setTemplateLibraryError(error.message); }
    finally { setCreatingDeed(false); }
  }

  async function showLibrary() {
    if (!await saveBeforeSwitch()) return;
    controllers.current.forEach(controller => controller.abort());
    controllers.current.clear();
    stepHistory.current = [];
    setLibraryView(true); setTemplatesView(false);
  }

  async function openSaved(saved: SavedDeed) {
    try { saved = await openSavedDeed(saved); }
    catch (error) { setStorageError(String(error)); return; }
    const localFileMissing = saved.draft.sources.some(source => !saved.sourceFiles?.[source.id]?.length);
    const localTemplateMissing = saved.customTemplate && !saved.customTemplate.bytes;
    if (localTemplateMissing) saved = { ...saved, customTemplate: null, templateMode: 'built-in' };
    const deed = updateSavedDeedTemplate(saved, defaultTemplates);
    setStorageError('');
    if (deed !== saved) void persist(deed).catch(() => {});
    else setSaveStatus('saved');
    skipRestoreSave.current = true;
    clearTransient();
    draftName.current = deed.name;
    const restored: Draft = { ...deed.draft, sources: deed.draft.sources.map(source =>
      source.status === 'reading' || source.status === 'queued'
        ? { ...source, status: 'error', error: 'Reading was interrupted. Retry this upload.' }
        : source) };
    dispatch({ type: 'load', draft: restored });
    setSourceFiles(deed.sourceFiles || {});
    setPlanDrafts(deed.planDrafts || {});
    setReferencePlanDrafts(deed.referencePlanDrafts || {});
    setStep13PlanDrafts(deed.step13PlanDrafts || {});
    setStep13PlanSelectedSvgs(deed.step13PlanSelectedSvgs || {});
    setSelectedPlanSvgs(deed.selectedPlanSvgs || {});
    setExtraPartyRecords(deed.extraPartyRecords || { executant: [], claimant: [] });
    setTemplateMode(deed.templateMode || 'built-in');
    setCustomTemplate(deed.customTemplate || null);
    setLibraryTemplate(deed.libraryTemplate || null);
    setGenerationManifest(deed.generationManifest || null);
    setTemplatesView(false);
    setLibraryView(false);
    if (localFileMissing || localTemplateMissing) setStorageError('Some source files or the custom template are unavailable on this device. Reattach them if needed.');
  }

  async function duplicateSaved(deed: SavedDeed, displayName: string) {
    try { deed = await openSavedDeed(deed); }
    catch (error) { setStorageError(String(error)); return; }
    const copy = structuredClone(deed);
    copy.id = crypto.randomUUID();
    copy.draft.id = copy.id;
    copy.name = `Copy of ${displayName}`;
    copy.updatedAt = new Date().toISOString();
    copy.generationManifest = null;
    void persist(copy).catch(() => {});
  }

  function renameSaved(deed: SavedDeed) {
    const name = window.prompt('Rename saved document', deed.name)?.trim();
    if (name && name !== deed.name) void persist({ ...deed, name }).catch(() => {});
  }

  async function removeSaved(deed: SavedDeed) {
    if (!window.confirm(`Delete ${deed.name || deed.claimantNames.join(', ') || 'Unnamed deed'}? This removes the saved deed and its uploaded files.`)) return;
    try {
      await saveQueue.current.catch(() => {});
      await deleteDeed(deed.id);
      setLibraryRevision(value => value + 1);
      setStorageError('');
    } catch (error: any) { setStorageError(`Deed could not be deleted: ${error?.message || String(error)}`); }
  }

  async function exportSavedBackup() {
    setBackupBusy(true); setStorageError(''); setBackupNotice('');
    try {
      await saveQueue.current;
      const deeds = await listSavedDeeds();
      saveBlob(await createDeedBackup(await Promise.all(deeds.map(openSavedDeed))), `DeedCraft-saved-deeds-${new Date().toISOString().slice(0, 10)}.json`);
      setBackupNotice(`Exported ${deeds.length} saved ${deeds.length === 1 ? 'deed' : 'deeds'} with uploaded files and custom templates.`);
    } catch (error: any) { setStorageError(`Backup could not be exported: ${error?.message || String(error)}`); }
    finally { setBackupBusy(false); }
  }

  async function importSavedBackup(file?: File) {
    if (!file) return;
    setBackupBusy(true); setStorageError(''); setBackupNotice('');
    try {
      await saveQueue.current;
      const existing = await listSavedDeeds();
      const result = await readDeedBackup(file, existing);
      if (result.deeds.length) await saveDeeds(result.deeds);
      setDeedPage(0);
      setLibraryRevision(value => value + 1);
      setBackupNotice(`Imported ${result.deeds.length} saved ${result.deeds.length === 1 ? 'deed' : 'deeds'}. ${result.skipped} already present. ${result.copies} conflicting ${result.copies === 1 ? 'deed was' : 'deeds were'} kept as separate copies.`);
    } catch (error: any) { setStorageError(`Backup could not be imported: ${error?.message || String(error)}`); }
    finally { setBackupBusy(false); if (backupInput.current) backupInput.current.value = ''; }
  }

  const propertyIds = [...new Set(['primary', ...draft.propertyIds, ...Object.keys(resolved.values).filter(k => k.startsWith('property|') && !k.startsWith('property|transaction|')).map(k => k.split('|')[1])])];
  const activePropertyId = propertyIds.includes(draft.activePropertyId) ? draft.activePropertyId : 'primary';
  const activePropertyIndex = propertyIds.indexOf(activePropertyId);

  const guidedSeeds = useMemo(() => Object.fromEntries(scheduleRecords(state).map(({ id }) => [
    id, guidedPlanFromDraft(state, id, PROPERTY_DIMENSIONS.fields
      .filter(field => Object.hasOwn(resolved.values, fieldKey('property', id, field.id))).map(field => field.id)),
  ])), [state, resolved.values]);
  const previousGuidedSeeds = useRef<{ draftId: string; seeds: typeof guidedSeeds } | undefined>(undefined);
  const activePlanSeed = guidedSeeds[activePropertyId] || guidedSeeds.primary;
  const savedPlan = step13PlanDrafts[activePropertyId];
  const activePlanDraft = syncPlanWithDeed(savedPlan || activePlanSeed, activePlanSeed);
  const activePlanSelection = step13PlanSelectedSvgs[activePropertyId];
  const isActivePlanSelected = !!activePlanSelection && activePlanSelection === selectedPlanSvgs[activePropertyId];
  const invalidateGuidedAttachments = (ids: string[]) => {
    const without = (old: Record<string, string>, matches: (id: string) => boolean) => {
      if (!ids.some(id => id in old && matches(id))) return old;
      const next = { ...old };
      for (const id of ids) if (matches(id)) delete next[id];
      return next;
    };
    setSelectedPlanSvgs(old => without(old, id => old[id] === step13PlanSelectedSvgs[id]));
    setStep13PlanSelectedSvgs(old => without(old, () => true));
  };
  useEffect(() => {
    const previous = previousGuidedSeeds.current;
    previousGuidedSeeds.current = { draftId: draft.id, seeds: guidedSeeds };
    const stale = Object.keys(step13PlanSelectedSvgs).filter(id => {
      const seed = guidedSeeds[id];
      const oldSeed = previous?.draftId === draft.id ? previous.seeds[id] : undefined;
      return oldSeed ? !samePlan(oldSeed, seed) : !seed;
    });
    if (stale.length) {
      invalidateGuidedAttachments(stale);
    }
    setStep13PlanDrafts(old => {
      let next = old;
      for (const [id, plan] of Object.entries(old)) {
        if (!guidedSeeds[id]) continue;
        const synced = syncPlanWithDeed(plan, guidedSeeds[id]);
        if (synced !== plan) {
          if (next === old) next = { ...old };
          next[id] = synced;
        }
      }
      return next;
    });
  }, [draft.id, guidedSeeds]);

  const propertyRecords = scheduleRecords(state);
  const setupOverviewRecords = isPartition ? propertyRecords.filter(record => draft.partitionData?.schedules.some(schedule => schedule.allotmentType !== 'cash' && schedule.partIds.includes(record.id))) : propertyRecords;
  const setupProperty = propertyRecords.find(record => record.id === activePropertyId);
  const setupPropertyIndex = propertyRecords.findIndex(record => record.id === activePropertyId);
  const setupCategory = setupProperty?.category || '';
  const setupStage = setupProperty?.values[setupCategory === 'Flat' ? 'flatStage' : 'houseStage'] || '';
  const setupPropertyLabel = setupPropertyTypeLabel(setupCategory, setupStage);
  const setupCashSchedule = draft.partitionData?.schedules.find(schedule => schedule.id === draft.partitionData?.selectedScheduleId)
    || draft.partitionData?.schedules.find(schedule => schedule.partIds.includes(activePropertyId));
  const setupCashScheduleIndex = setupCashSchedule ? draft.partitionData!.schedules.indexOf(setupCashSchedule) : -1;
  const setupScheduleLabel = partitionCashActive && setupCashScheduleIndex >= 0 ? `Schedule ${partitionScheduleLetter(setupCashScheduleIndex)}`
    : isPartition ? partitionPartLabel(draft.partitionData, activePropertyId) : `Schedule ${setupPropertyIndex + 1}`;
  const setupFormLabel = (draft.instrumentId === 'sale' ? SALE_DOCUMENT_OPTIONS.find(option => saleVariant(option.id) === draft.variantId)?.label : undefined)
    || deedDefinition.variants.find(option => option.id === draft.variantId)?.label || 'Draft form not selected';
  const setupFormHelp: Record<string, string> = {
    'outright-absolute-sale-deed': 'A sale by the owner, without a GPA or AGPA holder acting for them.',
    'sale-deed-by-gpa-holder': 'A GPA holder acts for the owner. Add the authority and principal details under Executant Details.',
    'sale-through-existing-agpa': 'An AGPA holder acts for the owner. Add the authority and principal details under Executant Details.',
    'sale-with-undivided-share': 'A sale of an undivided share. Optional shares and extents are entered for each party and property.',
    'family-gift': 'A gift within the family. Choose the Donee’s relationship to the Donor below.',
    'non-family-gift': 'A gift outside the family. Specify the Donee’s relationship to the Donor below.',
    'gift-to-trust-or-charity': 'A gift to a trust or charity. Enter the recipient and representatives under Claimant Details.',
    'municipal-gift': 'A gift to a local body, using its separate Word form.',
    'without-possession': 'Uses the source’s Without Possession clauses, without the separate possession-delivery clause.',
    'with-possession': 'Uses the source’s With Possession clauses, including delivery of possession.',
    'general-power-of-attorney': 'Appoints an attorney with the powers in the selected General GPA form.',
    'general-power-of-attorney-family': 'Appoints a family member. Choose each attorney’s relationship to the principal under Claimant Details.',
    'family-release': 'A release between family members. Enter named relationships and released rights in the later steps.',
    'co-owner-release': 'A release between co-owners. Enter the released rights and consideration in the later steps.',
    'family-partition': 'Allots property or cash among family members, with a separate schedule for each partitioner.',
    'co-owner-partition': 'Allots property or cash among co-owners, with a separate schedule for each partitioner.',
    'title-deed': 'Reconveyance using the Title Deed form. Add the mortgage and repayment details in the later steps.',
    'mortgage-deed-person-to-person-and-bank-to-person': 'Reconveyance using the Mortgage Deed form. Add the mortgage and repayment details in the later steps.',
  };
  const locateSetup = (id: string) => {
    const target = document.getElementById(id);
    const section = target?.matches('select, input, button') ? target : target?.closest('section') || target;
    if (id === 'setup-partition') {
      const amount = section?.querySelector<HTMLElement>('input[inputmode="decimal"]');
      if (amount) { amount.focus({ preventScroll: true }); amount.scrollIntoView({ block: 'center' }); return; }
    }
    section?.scrollIntoView({ block: 'center' });
    (section?.matches('select, input, button') ? section : section?.querySelector<HTMLElement>('select') || section?.querySelector<HTMLElement>('button, input'))?.focus({ preventScroll: true });
  };
  const combinedMarketStatus: LinkStageStatus = (() => {
    const states = propertyRecords.map(record => linkStageStatus('step5', record.id));
    if (states.includes('loading')) return 'loading';
    if (states.includes('error')) return 'error';
    if (states.includes('review')) return 'review';
    return states.some(Boolean) ? 'done' : null;
  })();
  const executantRecords = partyRecords(state, 'executant');
  const claimantRecords = partyRecords(state, 'claimant');
  const paymentPartyOptions = (side: 'executant' | 'claimant', records: typeof executantRecords) =>
    records.map((record, index) => ({
      id: index === 0 ? (side === 'executant' ? state.primaryExecutantId : state.primaryClaimantId) || 'primary' : record.id,
      name: partyDisplayName(record.values, side).trim(),
    })).filter(option => option.name);
  const planRecords = isPartition ? (draft.partitionData?.schedules || [])
    .filter(schedule => schedule.allotmentType !== 'cash')
    .flatMap(schedule => schedule.partIds.flatMap(id => propertyRecords.filter(record => record.id === id))) : propertyRecords;
  const planLabel = (id: string) => isPartition ? partitionPartLabel(draft.partitionData, id) : `Schedule ${propertyRecords.findIndex(record => record.id === id) + 1}`;
  const buildPlanPreviews = () => planRecords.flatMap(record => {
    const { id } = record;
    if (selectedPlanSvgs[id]) return [{ id, svg: selectedPlanSvgs[id], error: '' }];
    const plans = plansFor(draft, id);
    const unique = [...new Map(plans.map(plan => [JSON.stringify(plan.drawing), plan])).values()];
    if (!unique.length) return [];
    if (unique.length > 1) return [{ id, svg: '', error: 'Several drawings disagree. Select a reviewed plan in the editor.' }];
    const form: Record<string, string> = { ...propertyForm(state, record.values), category: record.category };
    const values = mergeValues({ ...state, form, unit: record.unit, additionalSchedules: [] });
    form.extentSqYards = values['Extent in Sq.yards']; form.extentSqMeters = values['Extent in Sq.Meters'];
    try {
      return [{ id, svg: registrationPlanSvg(form, unique[0].drawing, { vendors: executantRecords.map(r => r.values), buyers: claimantRecords.map(r => r.values) }), error: '' }];
    } catch (error) { return [{ id, svg: '', error: error instanceof Error ? error.message : String(error) }]; }
  });
  const showSchedulePreview = !libraryView && !templatesView && (step === 3 || step === 8);
  const scheduleMerges = useMemo(() => showSchedulePreview ? scheduleMergesFor(state) : [], [showSchedulePreview, state]);
  const templateBoundPreview = useMemo(() => showSchedulePreview
    ? bindTemplateFields(fieldContract, templateFieldResolution.data, mergeValues(state), scheduleMerges, rewritesFor(state))
    : { schedules: [] }, [showSchedulePreview, state, fieldContract, templateFieldResolution.data, scheduleMerges]);
  const activeScheduleMerge = scheduleMerges[activePropertyIndex];
  const claimantIds = partyRecordIds('claimant');
  const executantIds = partyRecordIds('executant');
  const includeTypingStamp = (draft.manual.includePreparedBy ?? 'true') === 'true';
  const hasSavedTypingDetails = ['typingStampName', 'typingStampPlace', 'typingStampMobile']
    .some(key => Object.hasOwn(draft.manual, key));
  const typingDetails = hasSavedTypingDetails ? {
    typingStampName: draft.manual.typingStampName ?? '',
    typingStampPlace: draft.manual.typingStampPlace ?? '',
    typingStampMobile: draft.manual.typingStampMobile ?? '',
  } : {
    typingStampName: 'Gundlapelli Sampath',
    typingStampPlace: 'Sircilla',
    typingStampMobile: '9866270006',
  };
  function editTypingDetail(key: keyof typeof typingDetails, value: string) {
    if (!hasSavedTypingDetails) {
      for (const [otherKey, otherValue] of Object.entries(typingDetails)) {
        if (otherKey !== key) dispatch({ type: 'manual', key: otherKey, value: otherValue });
      }
    }
    dispatch({ type: 'manual', key, value });
  }
  const typingName = typingDetails.typingStampName.trim().toLocaleUpperCase('en-IN');
  const typingMobile = typingDetails.typingStampMobile.trim();
  const typingStamp = includeTypingStamp && typingName && isMobileNumber(typingMobile)
    ? { name: typingName, mobile: typingMobile, place: typingDetails.typingStampPlace }
    : undefined;

  async function enteredDetailsWord(reasons: string[], reason: string) {
    const { Document, Packer, Paragraph } = await import('docx');
    const fields = new Map([...ALL_FIELDS, ...PERSON_FIELDS, ...RECONVEYANCE_FIELDS].map(field => [field.id, field.label]));
    const stampTotal = formatDeedAmount(stampPaperValue(state.form));
    const details = Object.entries(resolved.values).flatMap(([key, value]) => {
      const [role, record, field] = key.split('|');
      const label = fields.get(field);
      const printed = /(?:mobile|phone)$/i.test(field) ? deedMobile(value) : value;
      const reconveyanceDimension = deedDefinition.id === 'reconveyance' && /^dimension(?:North|South|East|West)$/.test(field);
      return label && field !== 'stampValue' && !reconveyanceDimension && printed.trim() ? [new Paragraph({ text: `${role} ${record} / ${label}: ${printed}` })] : [];
    });
    if (stampTotal) details.push(new Paragraph({ text: `Stamp paper value (₹): ${stampTotal}` }));
    for (const instance of templateFieldResolution.instances) {
      if (instance.value) details.push(new Paragraph({ text: `${instance.record.label} / ${instance.field.label}: ${instance.value}` }));
    }
    const blob = await Packer.toBlob(new Document({ sections: [{ children: [
      new Paragraph({ text: `${deedDefinition.label.toUpperCase()} — INCOMPLETE DRAFT DETAILS`, heading: 'Heading1' }),
      new Paragraph('The deed template could not be rendered. Review and complete the draft before use.'),
      ...[...new Set([...reasons, reason])].map(text => new Paragraph(text)), ...details,
    ] }] }));
    return blob;
  }

  async function generatePlanPdf() {
    setExporting(true); setMessage(''); setPlanPdfErrors([]);
    try {
      const previews = buildPlanPreviews();
      if (!previews.length) {
        setPlanPdfErrors([{ message: 'No drawing is ready for PDF export. Open the property plan editor and choose Use this plan in deed for the schedule you want to export.' }]);
        return;
      }
      const pages = await Promise.all(previews.map(async preview => {
        try {
          if (preview.error) throw new Error(preview.error);
          return { png: await planPng(preview.svg) };
        } catch (error) {
          return { error: { id: preview.id, message: `${planLabel(preview.id)}: ${error instanceof Error ? error.message : String(error)}` } };
        }
      }));
      const errors = pages.flatMap(page => page.error ? [page.error] : []);
      if (errors.length) { setPlanPdfErrors(errors); return; }
      const pdf = await planPdf(pages.flatMap(page => page.png ? [page.png] : []));
      if (current.current.id !== draft.id || current.current.revision !== draft.revision) return;
      saveBlob(pdf, deedFilename(state, draftName.current).replace(/\.docx$/, '-plan.pdf'));
      setMessage(`Downloaded plan PDF for ${previews.map(preview => planLabel(preview.id)).join(', ')}.`);
    } catch (error) {
      setPlanPdfErrors([{ message: error instanceof Error ? error.message : String(error) }]);
    } finally { setExporting(false); }
  }

  async function generate(kind: 'word' | 'telugu', confirmedReasons?: string[], options: {
    source?: DeedTemplateSource; detailsReason?: string; omitPlans?: string[];
  } = {}) {
    const allowIncomplete = confirmedReasons !== undefined;
    const reasons = [...new Set([
      ...(confirmedReasons || []),
      ...notices.map(item => `${item.label}: ${item.reason}`),
      ...(includeTypingStamp && !typingStamp ? ['Enter the name and a 10-digit mobile number to include the Typed By stamp.'] : []),
      ...deedRelease.reasons, ...authorityErrors, ...templateFieldErrors, ...(mergeValues(state)['Minor Representation Errors'] || '').split('\n').filter(Boolean),
    ])];
    const snapshot = draft;
    const context = { draftId: snapshot.id, revision: snapshot.revision, templateKey };
    const stillCurrent = () => current.current.id === snapshot.id && current.current.revision === snapshot.revision && activeTemplateKeyRef.current === templateKey;
    if (reasons.length && !allowIncomplete && templateReady) { setDownloadWarning({ kind, reasons, ...context }); return; }
    setExporting(true); setMessage('');
    const source = options.source || activeTemplateSource;
    const recoverTemplate = (reason: string) => {
      if (!stillCurrent()) return;
      const defaultVersion = defaultPin;
      const configuredValuesFitDefault = !templateFieldResolution.instances.some(instance => instance.value)
        || canonicalContract(defaultPin?.fieldContract) === canonicalContract(fieldContract);
      const fallback = !options.source && templateMode === 'custom' && defaultVersion && configuredValuesFitDefault
        ? { source: defaultSource, version: defaultVersion } : undefined;
      const failedName = source.kind === 'custom' || source.kind === 'library' && templateReady ? source.name : 'The selected Word template';
      setDownloadRecovery({
        ...context, title: 'Word template could not be rendered', issues: [`${failedName}: ${reason}`,
          ...(!configuredValuesFitDefault && templateMode === 'custom' ? ['The published default cannot carry the configured fields entered for this template.'] : []),
          ...(allowIncomplete ? [] : reasons)],
        retry: () => void generate(kind, confirmedReasons, options),
        proceedLabel: fallback ? `Download with ${fallback.version.name} (${fallback.version.versionId})`
          : kind === 'telugu' ? 'Download English incomplete details draft' : 'Download incomplete details draft',
        proceed: () => fallback ? void generate(kind, reasons, { source: fallback.source })
          : void generate('word', reasons, { detailsReason: reason }),
      });
    };
    try {
      requireCurrentDeedRules(await listTemplates());
      if (!options.source && !options.detailsReason && !templateReady) {
        recoverTemplate(customTemplate?.validation.errors.join(' ') || 'Choose a compatible custom Word template in Reverify.');
        return;
      }
      let blob: Blob;
      let manifest: GenerationManifest | undefined;
      if (options.detailsReason) {
        blob = await enteredDetailsWord(reasons, options.detailsReason);
      } else {
        const deedValues = mergeValues(state);
        const scheduleMerges = scheduleMergesFor(state);
        const inputSnapshotHash = await sha256(new TextEncoder().encode(JSON.stringify({ deedValues, typingStamp, maskAadhaar, partitionData: snapshot.partitionData, saleAuthority: snapshot.saleAuthority, scheduleMerges, selectedPlanSvgs, templateFieldData: templateFieldResolution.data })));
        try {
          const rendered = await renderArtifact(compileDeed({
            state, instrumentId: snapshot.instrumentId, variantId: snapshot.variantId, snapshotHash: inputSnapshotHash, values: deedValues,
            schedules: scheduleMerges, rewrites: rewritesFor(state),
            unresolvedWarnings: [...reasons, ...templateFieldResolution.instances.filter(instance => !instance.value).map(instance => `${instance.field.label}: write-in blank`)],
            templateFieldData: templateFieldResolution.data,
          }, source, allowIncomplete), 'docx', source);
          blob = rendered.result.blob;
          manifest = rendered.manifest;
        } catch (error) {
          recoverTemplate(error instanceof Error ? error.message : String(error));
          return;
        }
      }
      const attachments = await Promise.all(planRecords.flatMap((record, index) =>
        selectedPlanSvgs[record.id] && !options.omitPlans?.includes(record.id) ? [{ id: record.id, schedule: index + 1, svg: selectedPlanSvgs[record.id] }] : []
      ).map(async plan => {
        try {
          return { page: { schedule: plan.schedule, label: isPartition ? planLabel(plan.id) : undefined, png: await planPng(plan.svg) } };
        } catch (error) {
          return { failure: { id: plan.id, message: `${planLabel(plan.id)}: ${error instanceof Error ? error.message : String(error)}` } };
        }
      }));
      if (!stillCurrent()) { setMessage('The deed or its template changed. Download again to use the current version.'); return; }
      const failedPlans = attachments.flatMap(attachment => attachment.failure ? [attachment.failure] : []);
      const recoverPlans = (failures: typeof failedPlans) => {
        setDownloadRecovery({ ...context, title: 'Attached plans could not be rendered', issues: failures.map(plan => plan.message),
          retry: () => void generate(kind, confirmedReasons, options),
          proceedLabel: 'Download without listed plans',
          proceed: () => void generate(kind, confirmedReasons, { ...options, omitPlans: [...(options.omitPlans || []), ...failures.map(plan => plan.id)] }),
        });
      };
      if (failedPlans.length) { recoverPlans(failedPlans); return; }
      const pages = attachments.flatMap(attachment => attachment.page ? [attachment.page] : []);
      let assembled: Blob;
      try {
        assembled = await appendRegistrationPlans(blob, pages, typingStamp);
      } catch (error) {
        if (!pages.length) throw error;
        await appendRegistrationPlans(blob, [], typingStamp);
        if (!stillCurrent()) return;
        const message = error instanceof Error ? error.message : String(error);
        recoverPlans(pages.map(page => {
          const id = planRecords[page.schedule - 1].id;
          return { id, message: `${planLabel(id)}: ${message}` };
        }));
        return;
      }
      const word = maskAadhaar ? await maskDeedAadhaar(assembled) : assembled;
      let output = word;
      if (kind === 'telugu') {
        const { translateDeedToTelugu } = await import('./telugu-deed');
        const fields = Object.entries(resolved.values);
        const identifiers = fields.flatMap(([key, value]) =>
          /(?:aadhaar|pan|phone|mobile|account|reference|no|code)$/i.test(key)
            && !/(?:address|street|locality|village|mandal|district)/i.test(key) ? [value] : []);
        const namesAndPlaces = fields.flatMap(([key, value]) =>
          /(?:name|village|mandal|district|locality|bank|branch|sro)$/i.test(key) && !/(?:address|street)/i.test(key)
            ? [value] : []);
        if (typingStamp) {
          identifiers.push(deedMobile(typingStamp.mobile));
          namesAndPlaces.push(typingStamp.name, typingStamp.place);
        }
        output = await translateDeedToTelugu(word, identifiers, undefined, namesAndPlaces);
      }
      const outputHash = manifest ? await sha256(new Uint8Array(await word.arrayBuffer())) : undefined;
      if (!stillCurrent()) { setMessage('The deed or its template changed. Download again to use the current version.'); return; }
      setGenerationManifest(manifest && outputHash && !options.omitPlans?.length ? { ...manifest, outputHash } : null);
      const outstandingCount = reasons.length + templateFieldResolution.instances.filter(instance => !instance.value).length;
      const omitted = options.omitPlans?.map(planLabel) || [];
      const filename = deedFilename(state, draftName.current);
      saveBlob(output, filename);
      const feedback = options.detailsReason ? 'Downloaded an incomplete Word draft containing the entered details.' : outstandingCount
        ? `Downloaded an incomplete draft with ${outstandingCount} outstanding items. Review and complete it before signing or registration.`
        : 'Downloaded using the current verified and manually entered details.';
      setMessage([feedback, options.source?.kind === 'library' ? `Template used: ${options.source.name} (${options.source.versionId}).` : '',
        omitted.length ? `Omitted attached plans: ${omitted.join(', ')}.` : '',
        kind === 'telugu' ? 'Compare the translation with the English deed before signing or registration.' : ''].filter(Boolean).join(' '));
    } catch (error) {
      setMessage(`Download could not be prepared: ${error instanceof Error ? error.message : String(error)}`);
    } finally { setExporting(false); }
  }

  async function chooseTemplate(file?: File) {
    if (!file) return;
    const validationRevision = ++templateValidationRevision.current;
    setValidatingTemplate(true); setMessage('');
    try {
      if (file.size > MAX_CUSTOM_TEMPLATE_BYTES) {
        if (customTemplate?.validation.valid) { setMessage('The replacement is larger than 20 MB. Your existing template and entered details are retained.'); return; }
        setCustomTemplate({
          kind: 'custom', name: file.name, hash: `oversized:${file.size}`, bytes: new Uint8Array(),
          validation: { valid: false, errors: ['The template is larger than 20 MB.'], detectedPlaceholders: [], omittedPlaceholders: [] },
        });
        return;
      }
      const [buffer, hash] = await Promise.all([file.arrayBuffer(), fileHash(file)]);
      const bytes = new Uint8Array(buffer);
      const compatibleContract = fieldContract;
      const validation = await validateDeedTemplate(bytes, draft.instrumentId || 'sale', draft.variantId, file.name, compatibleContract);
      if (validationRevision !== templateValidationRevision.current) return;
      if (!validation.valid && customTemplate?.validation.valid) {
        setMessage(`The replacement was not applied. ${validation.errors.join(' ')} Your existing template and entered details are retained.`);
        return;
      }
      setCustomTemplate({ kind: 'custom', name: file.name, hash, bytes, validation, fieldContract: compatibleContract });
    } catch (error: any) {
      if (validationRevision !== templateValidationRevision.current) return;
      if (!customTemplate?.validation.valid) setCustomTemplate(null);
      setMessage(`Template could not be checked: ${error?.message || 'Please choose another file.'}`);
    } finally {
      if (validationRevision === templateValidationRevision.current) {
        setValidatingTemplate(false);
        if (templateInput.current) templateInput.current.value = '';
      }
    }
  }

  async function downloadStarterTemplate() {
    try {
      const bytes = await templateBytes(defaultSource);
      saveBlob(new Blob([bytes as any], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), `DeedCraft-${isRelease ? 'Release' : isReconveyance ? 'Reconveyance' : generalPoa ? 'General-Power-of-Attorney' : agreementSaleGpa ? 'Agreement-of-Sale-Cum-GPA' : draft.instrumentId === 'gift' ? 'Gift' : 'Sale'}-Deed-Template.docx`);
    } catch (error: any) {
      setMessage(`Starter template could not be downloaded: ${error?.message || 'Please retry.'}`);
    }
  }

  const patchPayment = (record: string, patch: Partial<Payment>) => {
    const currentAmount = state.payments.find(payment => payment.id === record)?.amount;
    const error = patch.amount !== undefined && patch.amount !== currentAmount
      ? paymentPatchError(state.payments, record, patch, state.form.consid)
      : null;
    if (error) { setMessage(error); return false; }
    for (const [key, value] of Object.entries(patch)) {
      const str = Array.isArray(value) ? value.join(',') : typeof value === 'boolean' ? (value ? 'true' : '') : String(value ?? '');
      edit('payment', record, key, str);
    }
    return true;
  };
  const addPayment = (mode: Payment['mode']) => {
    const record = `payment-${Date.now()}`;
    edit('payment', record, 'mode', mode);
    if (Number.isFinite(vm.balanceN) && vm.balanceN > 0) edit('payment', record, 'amount', String(Math.round(vm.balanceN)));
  };
  const removePayment = (record: string) => {
    dispatch({ type: 'remove-record', role: 'payment', record });
  };
  const clearLinkRecord = (record: string) => {
    scopedRemoval.current = draft.id;
    dispatch({ type: 'remove-record', role: 'link', record });
  };
  const propertyForLinkRecord = (record: string) => draft.linkPropertyRecords[record]
    || draft.sources.find(source => source.assignment?.role === 'link' && source.assignment.record === record)?.assignment?.propertyRecord
    || 'primary';
  const addProperty = () => {
    const id = crypto.randomUUID();
    dispatch({ type: 'add-property', id });
  };
  const confirmUnverified = (review: PendingReview, value: string) => {
    const target = reviewTarget(review);
    if (target) edit(target.role, target.record, target.field, value);
    setPendingReviews(queue => queue.filter(item => item.id !== review.id));
  };
  const dismissUnverified = () => setPendingReviews(queue => queue.slice(1));

  const giftRelationshipPanel = <section className="panel gift-relationship-panel" aria-label="Gift relationship">
          {step === 0 ? <h3>Donee relationship to Donor</h3> : <h2>Donee relationship to Donor</h2>}

          <label className="field"><span>Relationship for gift</span><select aria-label="Relationship for gift" value={state.form.giftRelationship || ''} onChange={event => edit('property', 'primary', 'giftRelationship', event.target.value)}>
            <option value="">Choose relationship</option>
            {GIFT_RELATIONSHIPS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            <option value="other">Other / mixed relationships</option>
          </select></label>
          {state.form.giftRelationship === 'other' && <label className="field"><span>Relationship wording</span><input placeholder="e.g. Son and Daughter" aria-label="Relationship wording" value={state.form.giftRelationshipCustom || ''} onChange={event => edit('property', 'primary', 'giftRelationshipCustom', titleCasePlaceName(event.target.value, true))} /><small>Enter the full phrase, for example “son and daughter” for two Donees. Confirm it applies to the listed Donors.</small></label>}
          <div className="gift-clause-preview"><strong>Clause preview</strong><p>{giftRelationshipValues(state)['Gift Relationship Recital'] || 'Choose a relationship to preview the gift recital.'}</p></div>
        </section>;
  return <TemplatePlacementSurface step={libraryView || templatesView ? -1 : step} activePropertyId={activePropertyId} draft={draft} contract={fieldContract} instances={templateFieldResolution.instances} dispatch={dispatch} onExtract={(files, record) => void runTemplateExtraction(files, record)} onReadSaved={() => void readSavedTemplateFields()} onCancel={cancelTemplateExtraction} sourceFiles={sourceFiles} busy={extractingTemplateFields} message={templateFieldMessage}><div className={`wizard-app modern-workspace`} data-theme={theme}>
    {setupDeleteId && !isPartition && propertyRecords.some(record => record.id === setupDeleteId) && (() => {
      const record = propertyRecords.find(item => item.id === setupDeleteId)!;
      return <SetupDeleteDialog number={propertyRecords.indexOf(record) + 1}
        label={setupPropertyTypeLabel(record.category, record.values[record.category === 'Flat' ? 'flatStage' : 'houseStage'])}
        finalSchedule={propertyRecords.length === 1} onCancel={() => setSetupDeleteId(null)}
        onDelete={() => {
          scopedRemoval.current = draft.id;
          dispatch({ type: 'remove-record', role: 'property', record: record.id });
          const omit = <T,>(plans: Record<string, T>) => Object.fromEntries(Object.entries(plans).filter(([id]) => id !== record.id));
          setStep13PlanDrafts(omit); setStep13PlanSelectedSvgs(omit); setSelectedPlanSvgs(omit);
          setPlanDrafts(omit); setReferencePlanDrafts(omit);
          setSetupDeleteId(null);
        }} />;
    })()}
    {!libraryView && !templatesView && !pendingReviews.length && !conflictKey && recitalReview &&
      <dialog className="download-warning-dialog" key={recitalReview.fingerprint}
        ref={element => { if (element && !element.open) element.showModal(); }}
        onCancel={event => event.preventDefault()} aria-labelledby="recital-owner-title">
        <h2 id="recital-owner-title">Whose name should this paragraph use?</h2>
        <p>{recitalReview.option === 'nala' ? 'NALA order' : recitalReview.option === 'houseTax' ? 'Property tax receipt' : 'Registered link deed'} · Property {recitalReview.propertyId === 'primary' ? 1 : Math.max(2, draft.propertyIds.indexOf(recitalReview.propertyId) + 1)}</p>
        <p>Choose the owner or acquiring party for this document’s paragraph.</p>
        {recitalReview.name && <button type="button" onClick={() => confirmRecitalName(recitalReview.name)}>Use {recitalReview.name} from this document</button>}
        <button type="button" onClick={() => confirmRecitalName(vendorNames)}>Use {vendorNames}, the current vendor</button>
        <form onSubmit={event => { event.preventDefault(); confirmRecitalName(recitalCustomName); }}>
          <label>Enter a different name <input required value={recitalCustomName} onChange={event => setRecitalCustomName(event.target.value)} /></label>
          <button className="primary" type="submit">Confirm name</button>
        </form>
      </dialog>}
    {!libraryView && !templatesView && !pendingReviews.length && conflictKey && conflictCandidates &&
      <dialog className="download-warning-dialog" key={conflictKey}
        ref={element => { if (element && !element.open) element.showModal(); }}
        onCancel={event => event.preventDefault()} aria-labelledby="field-conflict-title">
        <h2 id="field-conflict-title">Choose which value to use</h2>
        <p>{[...ALL_FIELDS, ...PERSON_FIELDS].find(field => field.id === conflictCandidates[0]?.field)?.label || conflictCandidates[0]?.field}</p>
        <ul>{conflictCandidates.map(candidate => <li key={candidate.id}>
          <button type="button" onClick={() => dispatch({ type: 'choose', key: conflictKey, candidateId: candidate.id })}>
            Use {candidate.value} from {candidate.sourceName}
          </button>
        </li>)}</ul>
        <form onSubmit={event => {
          event.preventDefault();
          const value = conflictValue.trim();
          if (value) dispatch({ type: 'keep-conflicting-value', key: conflictKey, value, evidence: conflictEvidenceKey(value, conflictCandidates) });
        }}>
          <label>Enter or keep your own value <input value={conflictValue} onChange={event => setConflictValue(event.target.value)} required /></label>
          <button className="primary" type="submit">Confirm value</button>
        </form>
      </dialog>}
    {downloadRecovery && downloadRecovery.draftId === draft.id && downloadRecovery.revision === draft.revision && downloadRecovery.templateKey === templateKey &&
      <dialog className="download-warning-dialog" ref={element => { if (element && !element.open) element.showModal(); }}
        onCancel={() => setDownloadRecovery(null)} aria-labelledby="download-recovery-title">
        <h2 id="download-recovery-title">{downloadRecovery.title}</h2>
        <ul>{downloadRecovery.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>
        <button autoFocus type="button" onClick={() => setDownloadRecovery(null)}>Cancel</button>
        <button type="button" onClick={() => { setDownloadRecovery(null); downloadRecovery.retry(); }}>Retry</button>
        {downloadRecovery.proceed && <button type="button" className="primary" onClick={() => {
          setDownloadRecovery(null); downloadRecovery.proceed?.();
        }}>{downloadRecovery.proceedLabel}</button>}
      </dialog>}
    {downloadWarning && downloadWarning.draftId === draft.id && downloadWarning.revision === draft.revision && downloadWarning.templateKey === templateKey &&
        <dialog className="download-warning-dialog" ref={element => { if (element && !element.open) element.showModal(); }}
          onCancel={() => setDownloadWarning(null)} aria-labelledby="download-warning-title">
          <h2 id="download-warning-title">Review download issues</h2>
          <ul>{downloadWarning.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>

          <button type="button" autoFocus onClick={() => setDownloadWarning(null)}>Cancel</button>
          {notices.length > 0 && <button type="button" onClick={() => { setDownloadWarning(null); goto(8); }}>Find details to fix</button>}
          <button type="button" className="primary" onClick={() => {
            const { kind, reasons } = downloadWarning;
            setDownloadWarning(null);
            void generate(kind, reasons);
          }}>Download Anyway</button>
        </dialog>}
    <ExtractDialog
      open={!!activeUpload}
      label={activeUpload?.label || 'Document'}
      fileNames={activeUpload?.names || []}
      steps={activeSteps.length ? activeSteps : [{ title: 'Preparing document', state: 'running' }]}
      error={activeSource?.error || ''}
      result={activeResult}
      onClose={() => setActiveUpload(null)}
      onCancel={cancelActiveUpload}
    />
    <UnverifiedReviewDialog review={pendingReviews[0] || null} onConfirm={confirmUnverified} onDismiss={dismissUnverified} />
    <a className="skip-link" href="#workspace-main">Skip to content</a>
    <header className="app-top"><a href="#" className="brand" onClick={event => { event.preventDefault(); void showLibrary(); }}><span className="brand-mark" aria-hidden="true">D</span><span className="brand-name">DeedCraft <small>MULTI-INSTRUMENT</small></span></a><div className="header-actions"><button type="button" className="theme-toggle" onClick={() => setTheme(current => current === 'light' ? 'dark' : 'light')} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}</button>{!libraryView && <IconButton icon={FolderOpen} label="Saved deeds" onClick={() => void showLibrary()} />}{!accountMenu && <LanguageToggle />}{(accountAdmin || templateAdmin) && !templatesView && <button type="button" onClick={() => setTemplatesView(true)}>Manage templates</button>}<button className="new-deed" disabled={creatingDeed} aria-busy={creatingDeed} onClick={() => void createDeed()}><Plus size={16} aria-hidden="true" />{creatingDeed ? 'Preparing…' : 'New deed'}</button>{accountMenu}</div></header>
    {templateLibraryError && <p className="notice" role="alert">Shared template library: {templateLibraryError} <button onClick={() => void refreshPublishedTemplate()}>Retry</button></p>}
    {templatesView ? <TemplateLibrary onClose={() => setTemplatesView(false)} onPublished={() => void refreshPublishedTemplate()} /> : libraryView ? <main id="workspace-main" tabIndex={-1} className="saved-deeds-dashboard">
      <section className="draft-options" aria-labelledby="draft-options-title">
        <h1 id="draft-options-title">Start a draft</h1>
        <div className="draft-options-grid">
          <button type="button" className="draft-option" disabled={creatingDeed} aria-busy={creatingDeed} onClick={() => void createDeed()}>
            <FileText className="draft-option-icon" size={24} aria-hidden="true" />
            <span><strong>Documents</strong><span>Draft a deed using the guided document workflow.</span></span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <a className="draft-option" href="/applications/index.html">
            <ListChecks className="draft-option-icon" size={24} aria-hidden="true" />
            <span><strong>Applications</strong><span>Fill and print CARD, market value and stamp forms.</span></span>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>
      </section>
      <div className="saved-deeds-heading"><div><h2>Saved deeds</h2><p>{savedDeedCount} saved {savedDeedCount === 1 ? 'deed' : 'deeds'} · Synced to your account · Source files stay on this device</p></div><button type="button" className="primary" disabled={creatingDeed} aria-busy={creatingDeed} onClick={() => void createDeed()}><Plus size={16} aria-hidden="true" />{creatingDeed ? 'Preparing…' : 'New deed'}</button></div>
      {storageError && <p className="notice" role="alert">{storageError}</p>}
      {libraryError && <p className="notice" role="alert">{libraryError} <button type="button" onClick={() => setLibraryRevision(value => value + 1)}>Retry</button></p>}
      {savedDeedCount > 0 && <div className="paper-library-grid"><section className="paper-library-list"><h2>Your drafts</h2>
      {savedDeedCount > 0 && <div className="library-toolbar"><label className="deed-search"><Search size={18} aria-hidden="true" /><span className="sr-only">Search saved deeds by name or deed type</span><input type="search" value={deedSearch} onChange={e => { setDeedPage(0); setDeedSearch(e.target.value); }} placeholder="Search by party name or deed type…" /></label><label className="library-sort"><span>Sort by</span><select aria-label="Sort by" value={deedSort} onChange={e => { setDeedPage(0); setDeedSort(e.target.value === 'type' ? 'type' : 'recent'); }}><option value="recent">Recently edited</option><option value="type">Deed type</option></select></label></div>}
      {savedDeedCount > 0 && !loadingLibrary && !savedDeeds.length && !libraryError && <p role="status">No deeds match “{deedSearch}”. <button type="button" className="quiet" onClick={() => { setDeedPage(0); setDeedSearch(''); }}>Clear search</button></p>}
      <div className="saved-deeds-list" aria-busy={loadingLibrary}>{!loadingLibrary && !libraryError && savedDeeds.map(deed => {
        const name = deed.name || partyRecords(appStateFor(deed.draft), 'claimant').map(p => partyDisplayName(p.values, 'claimant')).filter(Boolean).join(', ') || deed.claimantNames?.join(', ') || `Untitled ${deed.deedType.toLowerCase()}`;
        return <article className="saved-deed-card" key={deed.id}><div className="saved-deed-symbol" aria-hidden="true"><FileText size={26} strokeWidth={1.5} /></div>
          <div><h2>{name}</h2><p>{deed.draft.instrumentId === 'agreement_of_sale' ? 'Agreement of Sale Cum GPA' : deed.deedType} · Last edited {new Date(deed.updatedAt).toLocaleString('en-IN')}</p><div className="saved-deed-meta"><span title="Source documents" aria-label={`${deed.draft.sources.length} source documents`}><Files size={13} aria-hidden="true" />{deed.draft.sources.length}</span><span title="Last viewed step"><ListChecks size={13} aria-hidden="true" />{STEPS[normalizeWorkflowStep(deed.draft.instrumentId, deed.draft.step)]?.label || 'Overview'}</span><span>{savedTemplateStatus(deed, defaultTemplates).label}{savedTemplateStatus(deed, defaultTemplates).earlier ? ' · Updating to current default' : ''}</span></div></div>
          <div className="saved-deed-actions" role="group" aria-label="Deed actions"><button type="button" className="primary" onClick={() => openSaved(deed)}>Continue / Edit</button><details className="paper-draft-menu"><summary aria-label={`More actions for ${name}`}>•••</summary><div><button type="button" onClick={() => duplicateSaved(deed, name)}>Duplicate This Document</button>{deed.name && <button type="button" onClick={() => renameSaved(deed)}>Rename</button>}<IconButton label={`Delete ${deed.claimantNames?.join(', ') || 'deed'}`} onClick={() => void removeSaved(deed)} /></div></details></div>
        </article>; })}
      </div>
      {deedPageCount > 1 && !libraryError && <nav className="saved-deeds-pagination" aria-label="Saved deed pages">
        <span role="status">{!loadingLibrary && `Page ${deedPage + 1} of ${deedPageCount} · ${matchingDeedCount} deeds`}</span>
        <button type="button" aria-disabled={loadingLibrary || deedPage === 0} onClick={() => { if (!loadingLibrary && deedPage > 0) setDeedPage(deedPage - 1); }}>Previous</button>
        <button type="button" aria-disabled={loadingLibrary || deedPage + 1 >= deedPageCount} onClick={() => { if (!loadingLibrary && deedPage + 1 < deedPageCount) setDeedPage(deedPage + 1); }}>Next</button>
      </nav>}
      </section>
        {featuredDeed && <aside className="paper-featured-draft" aria-label="Most recently edited deed">
          <div className="paper-featured-top"><span>Recently edited</span><span>{featuredDeed.deedType}</span></div>
          <div className="paper-document-preview" aria-hidden="true"><div><b>D</b><strong>{featuredDeed.deedType}</strong><span /><span /><span /></div></div>
          <div className="paper-featured-info">
            <h2>{featuredDeed.name || featuredDeed.claimantNames?.join(', ') || `Untitled ${featuredDeed.deedType.toLowerCase()}`}</h2>
            <p>{STEPS[normalizeWorkflowStep(featuredDeed.draft.instrumentId, featuredDeed.draft.step)]?.label || 'Draft overview'}</p>
            <label>Draft progress <strong>{featuredProgress}%</strong><progress max={100} value={featuredProgress} /></label>
            <button type="button" className="primary" onClick={() => openSaved(featuredDeed)}>Resume draft →</button>
          </div>
        </aside>}
      </div>}
      {loadingLibrary ? <p role="status">Loading saved deeds…</p> : !libraryError && savedDeedCount === 0 && <section className="library-empty"><div className="empty-document"><FileText size={32} strokeWidth={1.5} aria-hidden="true" /></div><p className="eyebrow">FROM DOCUMENTS TO A DRAFT</p><h2>Your next deed starts here</h2><button type="button" className="primary" disabled={creatingDeed} aria-busy={creatingDeed} onClick={() => void createDeed()}>{creatingDeed ? 'Preparing your workspace…' : 'Create your first deed'} <ArrowRight size={17} aria-hidden="true" /></button><small>Your entries are saved automatically as you work.</small><ol className="getting-started"><li><b>01</b><span><strong>Set up your deed</strong>Choose the instrument and property type.</span></li><li><b>02</b><span><strong>Add & review details</strong>Upload documents or enter details manually.</span></li><li><b>03</b><span><strong>Review & download</strong>Resolve open checks and generate your deed.</span></li></ol></section>}
      <details className="paper-library-tools"><summary>Saved-deed backups and help</summary>
      <div className="library-toolbar"><button type="button" disabled={backupBusy || loadingLibrary} onClick={() => void exportSavedBackup()}>Export saved-deeds backup</button><input ref={backupInput} type="file" hidden accept=".json,application/json" onChange={event => void importSavedBackup(event.target.files?.[0])} /><button type="button" disabled={backupBusy || loadingLibrary} onClick={() => backupInput.current?.click()}>Import saved-deeds backup</button><small>The backup includes deed details, uploaded files and custom templates. Keep the file private when moving it to another computer.</small></div>
      {backupNotice && <p role="status">{backupNotice}</p>}
        <GettingStartedGuide />
      </details>
    </main> : <div className="shell" data-step={step}>
      <WorkflowNavigation steps={workflowSteps} current={step} statuses={vm.sectionStatuses} title={deedDefinition.label} onNavigate={goto} />

      <main id="workspace-main" tabIndex={-1} className="stage">
        <FieldIssues.Provider value={{
          issues: notices.filter(issue => issue.step === step),
          stepKey: feedbackStep,
          continued: continuedSteps.has(feedbackStep),
          touched: touchedFields,
          touch: touchField,
        }}>
        <p role="status">{saveLabel}</p>
        {saveStatus === 'error' && <button type="button" onClick={() => void persist(snapshot()).catch(() => {})}>Retry save</button>}
        {storageError && <p className="notice" role="alert">{storageError}</p>}
        {draft.sources.filter(source => source.assignment?.role !== 'link' && source.error?.includes('Reading was interrupted')).map(source => <div className="notice" key={source.id} role="alert">Upload interrupted: {source.name}. <button type="button" onClick={() => retryUpload(source)}>Retry upload</button></div>)}
        <header className="compact-step-header">
          <button type="button" className="workflow-back" onClick={goBack}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
          <div className="stage-head"><div className="step-title-line"><h1 id="workspace-title" tabIndex={-1}>{step < 0 ? 'Draft overview' : (workflowSteps.find(item => item.id === step)?.label || STEPS[step].label)}</h1><span className="step-position">{step < 0 ? 'Overview' : `Step ${displayedStep} of ${workflowSteps.length}`}</span></div></div>
        </header>
        {[-1, 3, 6, 7, 8].includes(step) && <TemplateAdditionalFields draft={draft} contract={fieldContract} instances={templateFieldResolution.instances.filter(instance => !instance.field.placement)} dispatch={dispatch} onExtract={(files, record) => void runTemplateExtraction(files, record)} onReadSaved={() => void readSavedTemplateFields()} onCancel={cancelTemplateExtraction} sourceFiles={sourceFiles} busy={extractingTemplateFields} message={templateFieldMessage} filterScope={step === 3 ? 'property' : step === 6 ? 'executant' : step === 7 ? 'claimant' : undefined} />}
        {fieldContract.fields.some(field => field.placement) && (extractingTemplateFields || templateFieldMessage) && <div className="notice"><p role="status">{templateFieldMessage}</p>{extractingTemplateFields && <button type="button" onClick={cancelTemplateExtraction}>Cancel additional-field read</button>}</div>}


        {step === -1 && <div className="dashboard">
          <section className="dashboard-hero" aria-labelledby="dashboard-title">
            <div className="dashboard-hero-copy">
              <span className="dashboard-kicker">CURRENT DRAFT <span aria-hidden="true">·</span> {deedDefinition.label}</span>
              <h2 id="dashboard-title">Your deed, at a glance</h2>

              <button type="button" className="dashboard-cta" onClick={() => goto(nextStep.id)}>{vm.filled === 0 ? 'Start drafting' : `Continue with ${nextStep.label}`} <span aria-hidden="true">→</span></button>
            </div>
            <div className="dashboard-progress" aria-label={`${vm.pct}% of applicable fields entered`}>
              <div className="progress-orbit" style={{ '--progress': `${vm.pct}%` } as React.CSSProperties}><div className="dashboard-progress-number">{vm.pct}<span>%</span></div></div>
              <span>Fields entered</span>
              <div className="progress-bar" role="progressbar" aria-label="Applicable fields entered" aria-valuenow={vm.pct} aria-valuemin={0} aria-valuemax={100}><div className="progress-fill" style={{ width: `${vm.pct}%` }} /></div>
            </div>
          </section>

          <div className="dashboard-stats">
            <div><span className="metric-icon"><Files size={20} aria-hidden="true" /></span><strong>{vm.filled}<span> / {vm.applicableCount}</span></strong><span>Applicable fields entered</span></div>
            <div><span className="metric-icon"><CircleCheck size={20} aria-hidden="true" /></span><strong>{workflowSteps.filter(s => s.id <= 8 && vm.doneIds.includes(s.id)).length}<span> / {workflowSteps.filter(s => s.id <= 8).length}</span></strong><span>Drafting steps complete</span></div>
            <div><span className="metric-icon"><ListChecks size={20} aria-hidden="true" /></span><strong>{vm.openCount}</strong><span>Readiness checks open</span></div>
          </div>
          <div className="paper-overview-grid">
          <section className="dashboard-section" aria-labelledby="workflow-title">
            <div className="dashboard-section-head"><div><p className="eyebrow">WORKFLOW</p><h2 id="workflow-title">Your drafting steps</h2></div><span>Choose any step to continue</span></div>
            {[1, 2, 3, 4].map(phase => <div className="dashboard-phase" key={phase}>
              <h3><span className="phase-icon">{phase === 1 ? <FolderOpen size={17} aria-hidden="true" /> : phase === 2 ? <LayoutGrid size={17} aria-hidden="true" /> : phase === 3 ? <Users size={17} aria-hidden="true" /> : <CircleCheck size={17} aria-hidden="true" />}</span><span>{['', 'Setup & sources', 'Property', hasPaymentStep(state.deedType) ? 'Parties & payments' : 'Parties', 'Review & finish'][phase]}</span><i /></h3>
              <div className="overview-grid">{workflowSteps.filter(s => s.phase === phase).map(s => (
                <button key={s.id} type="button" className={`overview-card${vm.doneIds.includes(s.id) ? ' done' : ''}${s.id >= 10 ? ' optional' : ''}`} onClick={() => goto(s.id)}>
                  <span className="overview-card-top"><b>{String(workflowSteps.indexOf(s) + 1).padStart(2, '0')}</b><em>{vm.sectionStatuses[s.id]}</em></span>
                  <span className="overview-card-title">{s.label}</span>
                  <small>{s.sub}</small>
                  <span className="overview-card-arrow" aria-hidden="true">→</span>
                </button>
              ))}</div>
            </div>)}
          </section>
          <div className="paper-overview-side">
          <section className="dashboard-section dashboard-readiness" aria-labelledby="readiness-title">
            <div className="dashboard-section-head"><div><p className="eyebrow">FINAL REVIEW</p><h2 id="readiness-title">Readiness checks</h2></div><span>{vm.openCount === 0 ? 'All checks complete' : `${vm.openCount} still open`}</span></div>
            <ul className="checks">{vm.checks.map((c: any) => <li key={c.label} className={c.ok ? 'ok' : ''}><span className="mark">{c.mark}</span><span><b>{c.label}</b><small>{c.note}</small></span></li>)}</ul>
            <button type="button" className="review-shortcut" onClick={() => goto(8)}><span className="review-shortcut-icon"><Check size={20} aria-hidden="true" /></span><span><strong>{notices.length ? `${notices.length} details need a closer look` : 'Ready for a final review'}</strong><small>{notices.length ? 'See outstanding details, grouped by drafting section.' : 'Read through your deed and confirm the details.'}</small></span><ArrowRight size={20} aria-hidden="true" /></button>
          </section>
          <div className="dashboard-details">
          <section className="dashboard-section" aria-label="Party summaries"><h2>Parties and representatives</h2>{(['executant', 'claimant'] as const).filter(side => !isPartition || side === 'executant').flatMap(side => partyRecords(state, side).map((party, index) => {
            const id = index === 0 ? (side === 'executant' ? state.primaryExecutantId : state.primaryClaimantId) || 'primary' : party.id;
            const count = state.partyPeopleByParty?.[partyKey(side, id)]?.representatives.length || 0;
            const open = notices.filter(n => n.step === (side === 'executant' ? 6 : 7)).length;
            const partyType = party.values[side + 'PartyType'] || 'Individual';
            return <div className="party-summary" key={side + id}><b>{partyDisplayName(party.values, side) || 'Unnamed ' + side}</b><span>{partyType}{isEntity(party.values, side) && partyType !== 'Local Bodies' ? ' · ' + count + ' representative(s)' : ''} · {open ? open + ' outstanding details on this side' : vm.sectionStatuses[side === 'executant' ? 6 : 7]}</span><button type="button" className="quiet" onClick={() => goto(side === 'executant' ? 6 : 7)}>Edit {side}</button></div>;
          }))}</section></div>
          </div>
          </div>
        </div>}

        {isPartition && step > 0 && <PartitionWorkspace draft={draft} state={state} dispatch={dispatch} step={step} onNavigate={goto} />}
        {step === 0 && <div className={isPartition ? 'setup-step partition-setup' : 'setup-step'}>
          <div className="paper-setup-columns">
          <section className="setup-card" aria-labelledby="setup-deed-title">
            <div className="workflow-section-heading"><div><h2 id="setup-deed-title">Settings for this deed</h2><p>Applies to every property schedule.</p></div></div>
            <div className="setup-card-content setup-fields">
              <PlacementSlot sectionId="setup-deed" anchorFieldId="instrumentId" position="before" />
              <label className="setup-field"><span>Deed type </span>
                <select id="setup-instrument" name="deed-type" aria-label="Deed type" aria-describedby="setup-deed-help" value={draft.instrumentId} onChange={event => dispatch({ type: 'instrument', instrumentId: event.target.value as Draft['instrumentId'] })}>
                  {INSTRUMENT_IDS.map(id => <option key={id} value={id}>{DEED_DEFINITIONS[id].label}</option>)}
                </select>
                <small id="setup-deed-help">Choose the transaction to see its draft forms.</small>
              </label>
              <PlacementSlot sectionId="setup-deed" anchorFieldId="instrumentId" position="after" />
              <PlacementSlot sectionId="setup-deed" anchorFieldId="variantId" position="before" />
              <label className="setup-field"><span>Sub Deed Type</span>
                <select id="setup-variant" name="draft-form" aria-label="Sub Deed Type" aria-describedby="setup-form-help" value={draft.variantId} onChange={event => dispatch({ type: 'instrument', instrumentId: draft.instrumentId, variantId: event.target.value })}>
                  {draft.instrumentId === 'sale' ? <>{!SALE_DOCUMENT_OPTIONS.some(option => saleVariant(option.id) === draft.variantId) && <option value={draft.variantId}>{deedDefinition.variants.find(option => option.id === draft.variantId)?.label || draft.variantId}</option>}{SALE_DOCUMENT_OPTIONS.map(option => <option key={option.id} value={saleVariant(option.id)}>{option.label}</option>)}</> : deedDefinition.variants.map(variant => <option key={variant.id} value={variant.id}>{variant.label}</option>)}
                </select>
                <small id="setup-form-help">{setupFormHelp[draft.variantId] || 'Choose the form that matches your transaction. Its wording comes from the selected Word template.'}</small>
              </label>
              <div className={`setup-reference ${deedRelease.ready ? 'is-ready' : 'needs-reference'}`} role="status">
                <FileText size={16} aria-hidden="true" /><div>{deedRelease.ready ? <span>Word template available</span> : <><strong>No Word template available for this form</strong><p>Choose another deed type or draft form with an available template.</p><button type="button" className="quiet" onClick={() => document.getElementById('setup-variant')?.focus()}>Choose another form</button></>}</div>
              </div>
              {draft.instrumentId === 'gift' && !municipalGift && giftRelationshipPanel}
              {municipalGift && <div className="setup-municipal-guidance"><strong>Recipient details</strong><p>Enter the recipient in Claimant Details; the property’s municipality does not set the recipient.</p><button type="button" className="quiet" onClick={() => goto(7)}>Open Claimant Details</button></div>}
              <PlacementSlot sectionId="setup-deed" anchorFieldId="variantId" position="after" />
              <PlacementSlot sectionId="setup-deed" />
            </div>
          </section>
          {isPartition && <div id="setup-partition"><PartitionWorkspace draft={draft} state={state} dispatch={dispatch} step={step} onNavigate={goto} /></div>}
              {setupOverviewRecords.length > 1 && <div className="setup-properties-overview" aria-label="Property setup overview"><strong>{setupOverviewRecords.length} properties</strong><ul>{setupOverviewRecords.flatMap((record, index) => {
                const stage = record.values[record.category === 'Flat' ? 'flatStage' : 'houseStage'];
                const missing = !record.category ? 'Choose property type' : ['Flat', 'Residential'].includes(record.category) && ![...HOUSE_OPTIONS, ...FLAT_OPTIONS].some(option => option.key === propertyChoice(record.category, stage)) ? 'Choose applicable stage' : '';
                return missing ? [<li key={record.id}><button type="button" onClick={() => { if (isPartition) { const schedule = draft.partitionData?.schedules.find(item => item.partIds.includes(record.id)); if (schedule) dispatch({ type: 'partition-data', value: { ...draft.partitionData!, selectedScheduleId: schedule.id } }); } dispatch({ type: 'active-property', id: record.id }); requestAnimationFrame(() => locateSetup('setup-property-title')); }}>{isPartition ? partitionPartLabel(draft.partitionData, record.id) : `Schedule ${index + 1}`}: {missing} <span aria-hidden="true">→</span></button></li>] : [];
              })}</ul>{setupOverviewRecords.every(record => record.category && (!['Flat', 'Residential'].includes(record.category) || [...HOUSE_OPTIONS, ...FLAT_OPTIONS].some(option => option.key === propertyChoice(record.category, record.values[record.category === 'Flat' ? 'flatStage' : 'houseStage'])))) && <p>Property types and applicable stages selected.</p>}</div>}
          {!partitionCashActive && <section className="setup-card" aria-labelledby="setup-property-title">
            <div className="workflow-section-heading"><div><h2 id="setup-property-title">Property details — {isPartition ? partitionPartLabel(draft.partitionData, activePropertyId) : `Schedule ${setupPropertyIndex + 1}`}</h2><p>{isPartition ? 'Edits apply to this property part.' : 'Edits apply to the selected schedule only.'}</p></div>

            </div>
            <div className="setup-card-content">
              {!isPartition && <div className="setup-schedules">{propertyRecords.length > 1 && <p>Switch schedules to edit a different property.</p>}<ScheduleSwitcher describeTypes records={propertyRecords} activeId={activePropertyId} onReorder={ids => dispatch({ type: 'record-order', scope: 'property', ids })} onSelect={id => dispatch({ type: 'active-property', id })} /><button type="button" className="quiet" onClick={addProperty}>+ Add another property</button></div>}

              <PlacementSlot sectionId="setup-property" anchorFieldId="category" position="before" />
              <ScheduleTypeControl editable partition={isPartition} municipal={municipalGift} key={activePropertyId} scheduleNumber={isPartition ? (draft.partitionData?.schedules.find(schedule => schedule.partIds.includes(activePropertyId))?.partIds.indexOf(activePropertyId) ?? 0) + 1 : setupPropertyIndex + 1} category={propertyRecords.find(record => record.id === activePropertyId)?.category || ''} stage={propertyRecords.find(record => record.id === activePropertyId)?.values[propertyRecords.find(record => record.id === activePropertyId)?.category === 'Flat' ? 'flatStage' : 'houseStage'] || ''} onChange={(value, stage) => { edit('property', activePropertyId, 'category', value); if (stage) edit('property', activePropertyId, value === 'Flat' ? 'flatStage' : 'houseStage', stage); }} /><PlacementSlot sectionId="setup-property" anchorFieldId="category" position="after" /><PlacementSlot sectionId="setup-property" />
              {!isPartition && <div className="setup-delete-area"><button type="button" className="setup-delete" onClick={() => setSetupDeleteId(activePropertyId)}>Delete Schedule {setupPropertyIndex + 1}</button></div>}
              </div>
          </section>}
          </div>

        </div>}

        {isRelease && [4,8].includes(step) && <ReleaseFields state={state} draft={draft} dispatch={dispatch} schedules={propertyRecords} onValue={(id,value)=>edit('property','primary',id,value)} />}
        {isReconveyance && [4,8].includes(step) && <section className="panel repayment-panel" aria-label="Reconveyance repayment">
          <header>
            <h2>Reconveyance repayment</h2>

          </header>
          <div className="repayment-breakdown">
            <div>
              <label className="field">
                <strong>Total Principal Amount (₹)</strong>
                <input placeholder="Principal amount in ₹" inputMode="decimal" aria-describedby="repayment-principal-source" value={repayment.overridden ? formatMoneyInput(state.form.principalOverride) : formatDeedAmount(repayment.principal)} onChange={event => edit('property','primary','principalOverride',event.target.value.replace(/,/g, ''))} />
              </label>
              <p id="repayment-principal-source">{repayment.overridden ? 'Manual principal' : 'Automatic principal'} · Link-document total ₹{formatDeedAmount(repayment.linkTotal) || '—'}</p>
              <button className="repayment-reset" type="button" onClick={() => edit('property','primary','principalOverride','')}>Use link-document total</button>
            </div>
            <div>
              <label className="field">
                <strong>Total Interest Amount (₹)</strong>
                <input readOnly aria-describedby="repayment-interest-source" value={formatDeedAmount(repayment.interest)} />
              </label>
              <p id="repayment-interest-source">Calculated from the mortgage records.</p>
            </div>
          </div>
          <label className="repayment-total">
            <span>Total Amount (₹)</span>
            <input readOnly value={formatDeedAmount(repayment.total)} />
          </label>
        </section>}
        {municipalGift && step === 8 && <section className="panel" aria-label="Municipal Gift details"><h2>Municipal Gift</h2><p><strong>Claimant:</strong> {partyRecords(state, 'claimant').map(record => partyDisplayName(record.values, 'claimant')).filter(Boolean).join(', ') || 'Complete Claimant Details.'}</p></section>}
        {draft.instrumentId === 'gift' && !municipalGift && [7, 8].includes(step) && giftRelationshipPanel}
        {authorityErrors.length > 0 && step === 8 && <details className="notice" open><summary>Complete document details ({authorityErrors.length})</summary><ul>{authorityErrors.map(error => <li key={error}>{error}</li>)}</ul><button type="button" onClick={() => goto(6)}>Open Executants and authority</button><button type="button" onClick={() => goto(0)}>Choose property type and stage</button></details>}
        {step === 1 && !partitionCashActive && (() => {
          const scope = 'link:' + activePropertyId;
          const records = inRecordOrder(recordOptions('link').filter(record => propertyForLinkRecord(record) === activePropertyId), draft.recordOrder?.[scope], id => id);
          const activeProperty = propertyRecords.find(record => record.id === activePropertyId);
          const category = activeProperty?.category || '';
          const options = [...TITLE_SECTION_IDS, ...(draft.instrumentId === 'sale' ? SALE_FINAL_OPTION_IDS : []), 'landLayoutLrs'].map(id => LINK_OPTIONS.find(option => option.id === id)!);
          const sectionRecords = (id: string) => records.filter(record => {
            const saved = resolved.values[fieldKey('link', record, 'linkOption')] || 'linkDoc';
            return saved === id || (id === 'landLayoutLrs' && saved === 'layoutLrs');
          });
          return <div className="documents-step">
          {!isPartition && <ScheduleSwitcher records={propertyRecords} activeId={activePropertyId} onReorder={ids => dispatch({ type: 'record-order', scope: 'property', ids })} onSelect={id => dispatch({ type: 'active-property', id })} />}
          <section className="property-context" aria-label="Selected property type">
            <span className="document-card-icon"><LayoutGrid size={20} aria-hidden="true" /></span>
            <div><span className="property-context-label">{isPartition ? partitionPartLabel(draft.partitionData, activePropertyId) : `Schedule ${activePropertyIndex + 1}`} · Property type</span><strong>{category ? category === 'Flat' ? flatLabel(activeProperty?.values.flatStage) : category : 'Property type not selected'}</strong></div>
            <button type="button" className="quiet" onClick={() => goto(0)}>{category ? 'Change type' : 'Choose type'}</button>
          </section>
          {!category ? <Empty>Choose this schedule's property type in Step 1 to add its documents.</Empty> : <>
          <div className="documents-toolbar"><div className="documents-intro"><div><h2>Documents</h2></div></div><AddLinkDocument sale={draft.instrumentId === 'sale'} key={activePropertyId} onAdd={addLinkDocument} /></div>

          {records.map(record => {
            const option = options.find(item => sectionRecords(item.id).includes(record));
            if (!option) return null;
                const form = Object.fromEntries([...option.fields.map(field => field.id), ...(draft.instrumentId === 'sale' && option.id === 'linkDoc' ? SALE_FINAL_OPTIONS.flatMap(history => history.fields.map(field => field.id)) : []), 'recitalPartyName', 'recitalPartySelection', 'recitalPartyReview', 'municipalLinkAuthority', 'municipalLinkEnclosure'].map(field => [field, resolved.values[fieldKey('link', record, field)] || '']));
                if (option.id === 'houseTax' && !form.bltNo) form.bltNo = resolved.values[fieldKey('link', record, 'assessmentPtinNo')] || '';
                const ensureRecord = () => {
                  if (!resolved.values[fieldKey('link', record, 'linkOption')]) {
                    dispatch({ type: 'link-property', record, propertyId: activePropertyId });
                    edit('link', record, 'linkOption', option.id);
                  }
                };
                return <RecordDropTarget key={record} scope={scope} id={record} ids={records} onChange={ids => dispatch({ type: 'record-order', scope, ids })}><TitlePointCard ordinal={sectionRecords(option.id).indexOf(record) + 1} option={isReconveyance && option.id === 'linkDoc' ? { ...option, fields: option.fields.map(field => ['mortgageAmount','mortgageInterestAmount'].includes(field.id) ? { ...field, hidden: false } : field) } : option.id === 'houseTax' ? { ...option, fields: option.fields.filter(field => !['bearingHNo', 'bltNo', 'assessmentPtinNo'].includes(field.id)) } : option} record={record} form={form}
                  instrument={draft.instrumentId} variant={draft.variantId} templateSource={activeTemplateSource}
                  onField={(field, value) => { ensureRecord(); edit('link', record, field, value); }}
                  onUpload={files => { ensureRecord(); void runUpload(files, { role: 'link', record, propertyRecord: activePropertyId }, `phase1:${option.id}` as ExtractionProfile); }}
                  sources={draft.sources.filter(source => source.assignment?.role === 'link' && source.assignment.record === record)}
                  uploadRecovery={draft.sources.filter(source => source.assignment?.role === 'link' && source.assignment.record === record && source.status === 'error').map(source =>
                    <div className="notice" key={source.id}>
                      <p role="alert">{source.name}. {source.error}{!sourceFiles[source.id]?.length && ' The original file is unavailable.'}</p>
                      {sourceFiles[source.id]?.length ? <button type="button" onClick={() => retryUpload(source)}>Retry upload</button>
                        : <><input type="file" hidden id={`reattach-${source.id}`} accept="image/*,.pdf,.docx" multiple onChange={event => {
                          const files = Array.from(event.currentTarget.files || []);
                          if (files.length) void runUpload(files, source.assignment, (source.profile || 'general') as ExtractionProfile, source);
                        }} /><button type="button" onClick={() => document.getElementById(`reattach-${source.id}`)?.click()}>Reattach file</button></>}
                    </div>)}
                  busy={!!sourceBusyFor('link', record)}
                  onDelete={() => clearLinkRecord(record)} />
              {option.id !== 'landLayoutLrs' && sectionRecords(option.id).at(-1) === record && <div className="add-document-row"><button type="button" className="quiet" onClick={() => addDocumentsAndOpenCard(() => [addLinkDocument(option.id)])}>+ Add another {option.id === 'linkDoc' ? 'Link Deed' : option.label}</button></div>}
            </RecordDropTarget>;
          })}
          {(HOUSE_PTIN_PAIR_CATEGORIES.includes(category) || category === 'Flat' || sectionRecords('houseTax').length > 0 || sectionRecords('assessment').length > 0) && <section className="panel" aria-label="Property tax identification">
            <h2>Schedule {activePropertyIndex + 1} · Property H.No. / PTIN</h2>
            <HousePtinPairsEditor
              serialized={housePtinPairsForSources({ ...activeProperty?.values, category }, state.linkRecordsBySchedule?.[activePropertyId] || [])}
              legacyHouseNo={(['Part open place', 'Demolished'].includes(category) ? activeProperty?.values.nearHNo || activeProperty?.values.bearingHNo : activeProperty?.values.bearingHNo) || ''}
              legacyPtin={activeProperty?.values.bltNo || ''}
              onChange={value => edit('property', activePropertyId, 'housePtinPairs', value)}
            />
          </section>}
          {category === 'Flat' && (flatStage(activeProperty?.values.flatStage) === 'Semi-Finished' || ['sale', 'agreement_of_sale'].includes(draft.instrumentId)) && <section className="panel flat-agreement-documents" aria-label="Landowner–developer agreements">
            <h2>Landowner–developer agreements</h2>
            <ScopedSectionUpload label="development / supplemental agreement" busy={!!sourceBusyFor('property', activePropertyId)} onUpload={files => void runUpload(files, { role: 'property', record: activePropertyId }, 'flat-agreements')} />
            <SourceFeedback sources={draft.sources.filter(source => source.profile === 'flat-agreements' && source.assignment?.record === activePropertyId)} />
            <PlacementRecord scope="property" id={activePropertyId}><FieldGroup group={{ ...GROUPS.find(group => group.title === 'Landowner–developer agreements')!, step: 1, title: 'Development & flat-allotment registration', placementSection: 'flat-agreement-documents', note: '' }} form={Object.fromEntries(['flatStage', ...GROUPS.find(group => group.title === 'Landowner–developer agreements')!.fields.map(field => field.id)].map(field => [field, resolved.values[fieldKey('property', activePropertyId, field)] || '']))} setField={(field, value) => edit('property', activePropertyId, field, value)} /></PlacementRecord>
          </section>}

          </>}
        </div>;
        })()}

        {step >= 2 && <div className={`workflow-step workflow-step-${step}`}>
        {step === 2 && !partitionCashActive && <LinkStageGate status={linkStageStatus('step3')} loading="Extracting jurisdiction from the property documents…">
          {!isPartition && <ScheduleSwitcher records={propertyRecords} activeId={activePropertyId} onReorder={ids => dispatch({ type: 'record-order', scope: 'property', ids })} onSelect={id => dispatch({ type: 'active-property', id })} />}
          <ScopedSectionUpload label="Jurisdiction" busy={!!sourceBusyFor('property', activePropertyId)} onUpload={files => void runUpload(files, { role: 'property', record: activePropertyId }, 'jurisdiction')} />
          <SourceFeedback sources={draft.sources.filter(source => source.profile === 'jurisdiction' && source.assignment?.record === activePropertyId)} visibleFields={GROUPS.filter(group => group.step === 2).flatMap(group => group.fields.map(field => field.id))} />
          <section className="panel"><SourceFeedback sources={draft.sources.filter(s => s.assignment?.role === 'link' && (s.assignment.propertyRecord || 'primary') === activePropertyId)} visibleFields={GROUPS.filter(g => g.step === 2).flatMap(g => g.fields.map(f => f.id))} /><RecordFieldGroup role="property" record={activePropertyId} category={propertyRecords.find(record => record.id === activePropertyId)?.category || ''} step={2} resolved={resolved} edit={edit} /></section>
        </LinkStageGate>}

        {step === 3 && !partitionCashActive && <LinkStageGate status={linkStageStatus('step4')} loading="Extracting the property schedule from the property documents…">
          <div className="paper-schedule-sheet">
          <ScopedSectionUpload label="Property Schedule" busy={!!sourceBusyFor('property', activePropertyId)} onUpload={files => void runUpload(files, { role: 'property', record: activePropertyId }, 'property-schedule')} />
          <div className="paper-schedule-tabs">
          {propertyRecords.length === 1 && <span className="paper-current-schedule">Schedule 1</span>}
          {!isPartition && <ScheduleSwitcher records={propertyRecords} activeId={activePropertyId} onReorder={ids => dispatch({ type: 'record-order', scope: 'property', ids })} onSelect={id => dispatch({ type: 'active-property', id })} />}
            <button type="button" className="quiet" onClick={addProperty}>+ Add another property</button>
          </div>
          <SourceFeedback sources={draft.sources.filter(source => source.profile === 'property-schedule' && source.assignment?.record === activePropertyId)} visibleFields={[...GROUPS.filter(group => group.step === 3).flatMap(group => group.fields.map(field => field.id)), ...PROPERTY_DIMENSIONS.fields.map(field => field.id), 'category', 'unit']} />
          {propertyRecords.filter(record => record.id === activePropertyId).map(record => {
            const id = record.id;
            const merge = activeScheduleMerge;
            const i = activePropertyIndex;
            const multipleProperties = propertyRecords.length > 1;
            const propertyGroups = groupsForStep(3, record.category).map(group => ({
              ...group,
              fields: group.fields.filter(field =>
                !(isReconveyance && RECONVEYANCE_HIDDEN_SCHEDULE_FIELDS.has(field.id)) &&
                !(isFinishedHouse(record.category, record.values.houseStage) && ['nearAdjacent', 'nearHNo'].includes(field.id))),
            })).filter(group => group.fields.length);
            if (!isReconveyance) {
              const boundaries = propertyGroups.map(group => group.title.startsWith('Boundaries')).lastIndexOf(true);
              propertyGroups.splice(boundaries + 1, 0, PROPERTY_DIMENSIONS);
            }
            const sectionNames = [...propertyGroups.map(group => group.title), ...(isHouseCategory(record.category) ? ['Structure Details'] : [])];
            return <section className="panel property-schedule-card" key={record.id} data-record-id={id}>
              <div className="property-card-heading"><span className="record-heading-icon"><House size={21} aria-hidden="true" /></span><div><h2>{isPartition ? partitionPartLabel(draft.partitionData, id) + ' · Property details' : multipleProperties ? `Schedule ${i + 1} · Property details` : 'Property details'}</h2></div><span className="record-kind">{isPartition ? partitionPartLabel(draft.partitionData, id) : `Schedule ${i + 1}`}</span>{!isPartition && <IconButton label={`Delete property schedule ${i + 1}`} onClick={() => setSetupDeleteId(id)} />}</div>
              <ScheduleTypeControl partition={isPartition} municipal={municipalGift} scheduleNumber={i + 1} category={record.category} stage={record.values[record.category === 'Flat' ? 'flatStage' : 'houseStage'] || ''} onChange={(value, stage) => { edit('property', id, 'category', value); if (stage) edit('property', id, value === 'Flat' ? 'flatStage' : 'houseStage', stage); }} />
              {multipleProperties && <div className="add-document-row"><IconButton icon={Pencil} label={`Edit documents for property ${i + 1}`} onClick={() => { dispatch({ type: 'active-property', id }); goto(1); }} /></div>}
              <SourceFeedback sources={draft.sources.filter(s => s.assignment?.role === 'link' && (s.assignment.propertyRecord || 'primary') === id)} visibleFields={[...GROUPS.filter(g => g.step === 3).flatMap(g => g.fields.map(f => f.id)), 'category', 'unit']} />
              <ReviewQueue sources={draft.sources.filter(s => s.assignment?.role === 'link' && (s.assignment.propertyRecord || 'primary') === id)} record={id} edit={edit} hiddenFields={isReconveyance ? RECONVEYANCE_HIDDEN_SCHEDULE_FIELDS : undefined} />
              <nav className="paper-form-index" aria-label="Property schedule sections">
                {sectionNames.map(title => <button key={title} type="button" onClick={event => {
                  const sheet = event.currentTarget.closest('.property-schedule-card');
                  const heading = Array.from(sheet?.querySelectorAll<HTMLElement>('.deed-section h2') ?? [])
                    .find(item => item.textContent?.trim().startsWith(title));
                  if (!heading) return;
                  heading.tabIndex = -1;
                  heading.focus({ preventScroll: true });
                  heading.scrollIntoView({ block: 'start' });
                }}>{title.replace('Property identification', 'Identification').replace('Structure & Annexure I-A', 'Annexure I-A').replace('Landowner–developer agreements', 'Development agreements')}</button>)}
              </nav>
              <RecordFieldGroup role="property" record={id} category={record.category} step={3} groupsOverride={propertyGroups} resolved={resolved} edit={edit}
                fallbackValues={{ bearingHNo: record.values.bearingHNo || '' }} />

              {isHouseCategory(record.category) && <StructureDetailsTable
                value={state.structureDetailsBySchedule[id] || newStructureDetails()}
                defaultRoof={record.values.roofMaterial || ''}
                authority={record.values.localAuthorityType || ''}
                onChange={value => dispatch({ type: 'structure-details', propertyId: id, value })}
                onNotice={setMessage}
              />}
              {merge && !isPartition && <PreviewDetails className="property-wording" summary={<><FileText size={16} aria-hidden="true" /><span>Preview schedule wording</span></>}><Section title="Schedule of property" telugu="ఆస్తి వివరణ"><SchedulePreview merge={templateBoundPreview.schedules[activePropertyIndex] || merge} templateSource={activeTemplateSource} /></Section></PreviewDetails>}
            </section>;
          })}
          {propertyRecords.length === 0 && <Empty>No property identified yet. Fill in property details above first.</Empty>}
          </div>
        </LinkStageGate>}

        {step === 4 && isPartition && !partitionCashActive && <section className="panel"><h2>Part value</h2><RecordFieldGroup role="property" record={activePropertyId} category={propertyRecords.find(record => record.id === activePropertyId)?.category || ''} step={4} resolved={resolved} edit={edit} groupsOverride={groupsForStep(4, propertyRecords.find(record => record.id === activePropertyId)?.category || '').filter(group => !group.fields.some(field => field.id === 'stampPaperMargin')).map(group => ({ ...group, title: 'Part valuation', fields: group.fields.map(field => field.id === 'consid' ? { ...field, id: 'partitionDeclaredValue', label: 'Declared part value (₹)' } : field) }))} /></section>}
        {step === 4 &&
          <RecordFieldGroup role="property" record="primary" step={4} category={propertyRecords[0]?.category || ''} resolved={resolved} edit={edit}
            groupsOverride={GROUPS.filter(group => group.fields.some(field => field.id === 'stampPaperMargin'))} />}

        {step === 4 && !isPartition && !isRelease && !isReconveyance && <LinkStageGate status={combinedMarketStatus} loading="Extracting market value from the property documents…">
          <section className="panel"><h2>Combined market value</h2>
            <SourceFeedback sources={draft.sources.filter(s => s.assignment?.role === 'link')} visibleFields={GROUPS.filter(g => g.step === 4).flatMap(g => g.fields.map(f => f.id))} />
            {propertyRecords.map((record, index) => <div key={record.id} style={index ? { marginTop: 20, paddingTop: 18, borderTop: `1px solid ${C.rule}` } : undefined}>
              {propertyRecords.length > 1 && <h3 style={{ margin: '0 0 10px', fontFamily: C.serif, color: C.ink }}>Schedule {index + 1}{record.category ? ` — ${record.category}` : ''}</h3>}
              <RecordFieldGroup role="property" record={record.id} category={record.category} step={4} omitConsideration={draft.instrumentId === 'gift' || index > 0} resolved={resolved} edit={edit}
                renderField={isHouseCategory(record.category) ? (field, value) => field.id === 'structValue' ? <div>
                  <input placeholder={field.label} aria-label={field.label} inputMode="decimal" value={formatMoneyInput(record.values.structValue ?? value)}
                    onChange={event => edit('property', record.id, STRUCTURE_VALUATION_OVERRIDE, event.target.value.replace(/,/g, ''))} />
                  {draft.manual[fieldKey('property', record.id, STRUCTURE_VALUATION_OVERRIDE)]?.trim() && <button type="button" className="quiet"
                    onClick={() => edit('property', record.id, STRUCTURE_VALUATION_OVERRIDE, '')}>Use calculated valuation</button>}
                </div> : undefined : undefined}
                groupsOverride={groupsForStep(4, record.category).filter(group => !group.fields.some(field => field.id === 'stampPaperMargin'))
                  .map(group => isHouseCategory(record.category) ? { ...group, fields: group.fields.map(field => field.id === 'structValue' ? { ...field, label: 'Structure Valuation (₹)', hint: 'Uses the total of priced structure rows. Enter an amount to override it.' } : field) } : group)} />
            </div>)}
            <div aria-live="polite"><h3>Total Consideration MV</h3><strong>{vm.persayINR || 'Enter the land extent and basic rate for each schedule.'}</strong></div>
          </section>
          {draft.instrumentId === 'gift' ? <section className="panel"><h2>Gift document value</h2><FieldGroup group={{ step: 4, title: 'Declared value', fields: [{ ...ALL_FIELDS.find(field => field.id === 'consid')!, label: 'Consideration / declared document value (₹)' }] }} form={state.form} setField={(id, value) => edit('property', 'primary', id, value)} /></section> : <><section className="panel" aria-label="Consideration value">
            <h2>Consideration value</h2>

            <strong style={{ fontSize: 22, color: C.ink }}>{vm.considINR || 'Enter sale consideration'}</strong>
            {hasPaymentStep(state.deedType) && vm.balanceN < 0 && <p role="status">Recorded payments exceed the consideration by {vm.balanceINR}. <button type="button" className="quiet" onClick={() => goto(5)}>Review payments</button></p>}
          </section>
          <section className="panel" aria-label="Consideration in words">
            <h2>Consideration in words</h2>
            <strong style={{ fontSize: 17, color: C.ink }}>{vm.considWords || 'Enter sale consideration to generate words'}</strong>
          </section>
          </>}
        </LinkStageGate>}

        {step === 5 && draft.instrumentId !== 'partition' && hasPaymentStep(state.deedType) && <section className="panel payments">
          <div className="finish-section-heading"><span className="finish-heading-icon"><CreditCard size={22} aria-hidden="true" /></span><div><h2>Payment summary</h2></div></div>
          <div className="payment-summary-grid"><div><span>Sale consideration</span><strong>{vm.considINR || 'Not entered'}</strong><button type="button" className="quiet" onClick={() => goto(4)}>Edit consideration <ArrowRight size={13} aria-hidden="true" /></button></div><div><span>Payments recorded</span><strong>{vm.paidINR || '₹0'}</strong><small>{state.payments.length} payment {state.payments.length === 1 ? 'record' : 'records'}</small></div><div className={vm.payMatched ? 'is-reconciled' : ''}><span>{vm.payMatched ? 'Reconciliation' : vm.balanceN < 0 ? 'Overpaid by' : 'Balance remaining'}</span><strong>{!state.form.consid.trim() ? 'Awaiting value' : vm.payMatched ? 'Matched' : vm.balanceINR || '₹0'}</strong><small>{vm.payMatched ? 'Payments match the consideration' : 'Compare payments with the sale consideration'}</small></div></div>
          <div className="payment-list-heading"><h3>Payment records</h3><span>Choose a method for each payment</span></div>
          {!state.payments.length && <div className="payment-empty"><CreditCard size={22} aria-hidden="true" /><div><strong>No payment records yet</strong></div></div>}
          {state.payments.map((p, i) => (
            <div key={p.id} data-record-id={p.id}><RecordMove scope="payment" id={p.id} ids={state.payments.map(item => item.id)} onChange={ids => dispatch({ type: 'record-order', scope: 'payment', ids })} /><FieldIssueRecord.Provider value={p.id}><PaymentCard index={i} payment={p} canRemove={true}
              vendors={paymentPartyOptions('executant', executantRecords)} vendees={paymentPartyOptions('claimant', claimantRecords)}
              onPatch={patch => patchPayment(p.id, patch)} onRemove={() => removePayment(p.id)} /></FieldIssueRecord.Provider></div>
          ))}
          <AddPayment onAdd={addPayment} remaining={vm.balanceN > 0 ? `Balance remaining: ${vm.balanceINR}` : ''} />
          <div className="payment-total">
            <span>Consideration: {vm.considINR || '—'}</span>
            <span>Paid so far: {vm.paidINR || '—'}</span>
            <span className={vm.payMatched ? 'ok' : ''}>{!state.form.consid.trim() ? 'Reconciliation pending: enter sale consideration' : vm.payMatched ? 'Reconciled with consideration' : vm.balanceINR ? `${vm.balanceN < 0 ? 'Overpaid by' : 'Short by'} ${vm.balanceINR}` : ''}</span>
          </div>
        </section>}

        {(step === 6 || step === 7) && (() => {
          const role: 'executant' | 'claimant' = step === 6 ? 'executant' : 'claimant';
          const noun = isPartition ? 'Partitioner' : isRelease || isReconveyance ? (step === 6 ? 'Releasor' : 'Releasee') : generalPoa ? step === 6 ? 'Principal' : 'Attorney' : step === 6 ? 'Executant' : 'Claimant';
          const combined = !isPartition && !isRelease && !isReconveyance && role === 'executant' && (state.saleDocument === 'gpa' || state.saleDocument === 'agpa');
          const records = partyRecordIds(role).filter(id => !combined || !state.saleAuthority?.attorneys.some(attorney => attorney.id === id));
          const changeCapacity = async (id: string, value: string) => {
            try {
              const originals = value.startsWith('Attorney') ? current.current.sources.filter(source => source.assignment?.role === 'executant' && source.assignment.record === id).flatMap(source => (sourceFiles[source.id] || []).map((file, index) => ({ file, documentId: `executant-source-${source.id}-${index}` }))) : [];
              const documents = await Promise.all(originals.map(({ file, documentId }) => new Promise<import('./sale-options').AuthorityDocument>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve({ id: documentId, name: file.name, size: file.size, dataUrl: String(reader.result) });
                reader.onerror = () => reject(new Error('Could not retain the identity upload. Please retry.'));
                reader.readAsDataURL(file);
              })));
              const next = changeExecutantCapacity(current.current, id, value, records);
              if (documents.length && next.saleAuthority) next.saleAuthority = { ...next.saleAuthority, attorneys: next.saleAuthority.attorneys.map(attorney => attorney.id === id ? { ...attorney, documents: [...(attorney.documents || []), ...documents.filter(document => !attorney.documents?.some(existing => existing.id === document.id))] } : attorney) };
              dispatch({ type: 'load', draft: next });
              setExtraPartyRecords(previous => ({ ...previous, executant: previous.executant.filter(record => record !== id) }));
            } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not change this person’s role. Please retry.'); }
          };
          const parties = <>
            {generalPoa && role === 'claimant' && <section className="panel" aria-label="GPA appointment recital"><h2>Appointment recital</h2><p>{poaValues(state)['Poa Appointment Recital']}</p></section>}
        {authorityErrors.length > 0 && step === 6 && <details className="notice" open={step !== 6}><summary>Complete document details ({authorityErrors.length})</summary><ul>{authorityErrors.map(error => <li key={error}>{error}</li>)}</ul><button type="button" onClick={() => goto(6)}>Open Executants and authority</button><button type="button" onClick={() => goto(0)}>Choose property type and stage</button></details>}
            {records.map((record, i, all) => {
              const busySource = sourceBusyFor(role, record);
              const card = <PartyRecordCard key={record} role={role} record={record} category={state.category} step={step} resolved={resolved} edit={edit}
                onCapacityChange={combined ? value => { if (!busySource) void changeCapacity(record, value); } : undefined}
                relationshipFields={generalPoa && role === 'claimant' && isFamilyPoa(state) && <div className="poa-relationship-fields">
                    <label className="field"><span>Relationship to principal(s)</span><select aria-label="Relationship to principal(s)" required value={resolved.values[fieldKey(role, record, 'poaRelationship')] || ''} onChange={event => edit(role, record, 'poaRelationship', event.target.value)}>
                      <option value="">Choose family relationship</option>{POA_RELATIONSHIPS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}<option value="other">Other family relationship</option>
                    </select></label>
                    {resolved.values[fieldKey(role, record, 'poaRelationship')] === 'other' && <label className="field"><span>Family relationship wording</span><input placeholder="e.g. Brother" aria-label="Family relationship wording" required value={resolved.values[fieldKey(role, record, 'poaRelationshipCustom')] || ''} onChange={event => edit(role, record, 'poaRelationshipCustom', titleCasePlaceName(event.target.value, true))} /><small>Enter this attorney’s relationship to the listed principal(s).</small></label>}
                    {!poaRelationship({ poaRelationship: resolved.values[fieldKey(role, record, 'poaRelationship')] || '', poaRelationshipCustom: resolved.values[fieldKey(role, record, 'poaRelationshipCustom')] || '' }) && <p role="status" className="notice">Choose this attorney’s family relationship before generating the GPA.</p>}
                  </div>}
                shareFields={partySharesEnabled(state) && records.length > 1 && <>
                  <PartyShareFields role={role} record={record} parties={records} schedules={propertyRecords}
                    shares={(role === 'executant' ? draft.vendorSharesBySchedule : draft.vendeeSharesBySchedule) || {}} manual={draft.manual} dispatch={dispatch} />
                </>}
                label={all.length > 1 ? `${noun} ${i + 1}` : isRelease || isReconveyance ? noun : undefined}
                onDelete={() => clearPartyRecord(role, record)}
                draft={draft} dispatch={dispatch} upload={(files, assignment, profile) => void runUpload(files, assignment, profile)} choose={(key, candidateId) => dispatch({ type: 'choose', key, candidateId })}
                onUpload={uploadFor(role, record)}
                sources={draft.sources.filter(s => s.assignment?.role === role && s.assignment.record === record)}
                busy={!!busySource} />;
              return combined ? card : <div key={record}><RecordMove scope={role} id={record} ids={records} onChange={ids => dispatch({ type: 'record-order', scope: role, ids })} />{card}</div>;
            })}
            <AddPartyRecord noun={noun} onAdd={addPartyRecord(role)} />
          </>;
          return role === 'executant' && !isPartition && !isRelease && !isReconveyance ? <SaleAuthorityEditor key={draft.id} state={state} principalIds={records} onRecordOrder={ids => dispatch({ type: 'record-order', scope: 'executant', ids })} onCapacityChange={changeCapacity} onDeleteAttorney={id => { const attorney = current.current.saleAuthority?.attorneys.find(item => item.id === id);
            if (!attorney || !window.confirm(`Remove executant attorney ${attorney.values.Name || 'with no name entered'}?`)) return;
            const cleared = draftReducer(current.current, { type: 'remove-party', role: 'executant', record: id }); dispatch({ type: 'load', draft: { ...cleared, saleAuthority: { ...cleared.saleAuthority!, attorneys: cleared.saleAuthority!.attorneys.filter(item => item.id !== id) } } }); }} onChange={value => dispatch({ type: 'sale-authority', value })} onApplyGpa={(authority, result) => { try { const next = withReplacedExecutantOrder(current.current, applyGpaExtraction(current.current, authority, result)); setExtraPartyRecords(records => ({ ...records, executant: [] })); dispatch({ type: 'load', draft: next }); return ''; } catch (error) { return error instanceof Error ? error.message : 'Could not fill GPA principals.'; } }} onApplyPerson={(person, role, targetId) => { try { dispatch({ type: 'load', draft: applyAuthorityPerson(current.current, person, role, targetId) }); return ''; } catch (error) { return error instanceof Error ? error.message : 'Could not fill this role.'; } }}>{parties}</SaleAuthorityEditor> : parties;
        })()}


        {step === 8 && <section className="panel reverify">
          <section className="template-field-summary" aria-label="Configured template fields"><h2>Template fields</h2>{templateFieldResolution.instances.filter(instance => instance.field.placement).map(instance => <div key={`${instance.field.id}:${instance.record.scope}:${instance.record.id}`}><strong>{instance.record.label} — {instance.field.label}</strong><span>{instance.value || '____'}</span>{instance.error && <p role="alert">{instance.error}</p>}<button type="button" onClick={() => gotoTemplateField(instance)}>Edit in {PLACEMENT_CATALOG.find(step => step.id === instance.field.placement?.stepId)?.label}</button></div>)}</section>
          <div className="finish-banner"><span className="finish-banner-icon"><ListChecks size={26} aria-hidden="true" /></span><div><span className="finish-kicker">FINAL REVIEW</span><h2>Give your deed a final check</h2></div><div className="finish-banner-metric"><strong>{vm.checks.filter(c => c.ok).length}<span> / {vm.checks.length}</span></strong><span>readiness checks complete</span></div></div>
          {generalPoa && <section aria-label="GPA appointment recital"><h2>Appointment recital</h2><p>{poaValues(state)['Poa Appointment Recital']}</p>{poaRelationshipErrors(state).map(error => <p key={error} role="status">{error}</p>)}</section>}
          <ReviewIssues steps={workflowSteps} issues={notices} onNavigate={goto} onNavigateIssue={gotoIssue} canNavigateIssue={canNavigateIssue} /><details className="completed-checks"><summary>View all readiness checks · {vm.checks.filter(c => c.ok).length} of {vm.checks.length} complete</summary>
          <ul className="checks">{vm.checks.map((c: any) => <li key={c.label} className={c.ok ? 'ok' : ''}><span className="mark">{c.mark}</span><span><b>{c.label}</b><small>{c.note}</small></span></li>)}</ul>
          </details>
          <PreviewDetails className="schedule-review" summary={<>Read {scheduleMerges.length > 1 ? 'property schedules' : 'the property schedule'} <span>Preview the wording before download</span></>}>
          {isPartition ? <PartitionPreview state={state} source={activeTemplateSource} /> : templateBoundPreview.schedules.map((merge, i) => <Section key={i} title={scheduleMerges.length > 1 ? `Property ${i + 1}` : 'Schedule of property'}><SchedulePreview merge={merge} templateSource={activeTemplateSource} /></Section>)}
          </PreviewDetails>
        </section>}

        {step === 8 &&
          <details className="template-picker review-template-picker">
            <summary>Word template for this draft</summary>
            <div className="template-choices">
              <label className={templateMode === 'built-in' ? 'selected' : ''}>
                <input type="radio" name="template-mode" checked={templateMode === 'built-in'} onChange={() => { setTemplateMode('built-in'); setMessage(''); }} />
                <span><b>Published / pinned template</b><small>{defaultPin?.name || `${instrumentTitle} template`}</small></span>
              </label>
              <label className={templateMode === 'custom' ? 'selected' : ''}>
                <input type="radio" name="template-mode" checked={templateMode === 'custom'} onChange={() => { setTemplateMode('custom'); setMessage(''); }} />
                <span><b>My template</b><small>Use a compatible tagged Word template for this draft.</small></span>
              </label>
            </div>
            {templateMode === 'custom' && <FileDropZone className="custom-template" disabled={validatingTemplate}>

              <div className="template-actions">
                <button type="button" className="gold" disabled={validatingTemplate} onClick={() => templateInput.current?.click()}>{validatingTemplate ? 'Checking…' : customTemplate ? 'Replace template' : 'Upload .docx template'}</button>
                <input ref={templateInput} type="file" disabled={validatingTemplate} accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={event => void chooseTemplate(event.target.files?.[0])} />
                <button type="button" onClick={() => void downloadStarterTemplate()}>Download starter template</button>
                {customTemplate && <IconButton label="Remove custom template" onClick={() => { templateValidationRevision.current++; setValidatingTemplate(false); setCustomTemplate(null); setMessage(''); if (templateInput.current) templateInput.current.value = ''; }} />}
              </div>
              {customTemplate?.validation.valid && <div className="template-status valid"><b>{customTemplate.name}</b><span>Compatible — {customTemplate.validation.detectedPlaceholders.length} supported placeholders found.</span>{customTemplate.validation.omittedPlaceholders.length > 0 && <small>{customTemplate.validation.omittedPlaceholders.length} optional starter placeholders are omitted from this template.</small>}</div>}
              {customTemplate && !customTemplate.validation.valid && <div className="template-status invalid" role="alert"><b>{customTemplate.name} is not compatible</b><ul>{customTemplate.validation.errors.map(error => <li key={error}>{error}</li>)}</ul></div>}
              {!customTemplate && !validatingTemplate && <small>No custom template selected. Upload a compatible .docx or choose the built-in template.</small>}
              <small>Per-deed custom templates are checked locally and are not sent to the extraction AI. Publish shared revisions from Dashboard → Templates. Compatibility checks do not legally approve customer-authored wording.</small>
            </FileDropZone>}
            {message && <p className="export-feedback" role="status">{message}</p>}
          </details>}
        {step === 9 && <div className="generation-columns">
          <section className="panel" aria-labelledby="deed-download-heading">
            <h2 id="deed-download-heading">Download deed</h2>
            <label className="typing-stamp-toggle">
              <input type="checkbox" checked={maskAadhaar} disabled={exporting} onChange={event => setMaskAadhaar(event.target.checked)} />
              Mask Aadhaar
            </label>
            <div className="language-actions" aria-busy={exporting}>
              <button type="button" className="primary" disabled={exporting || validatingTemplate} onClick={() => void generate('word')}>
                <span aria-hidden="true">EN</span>Download English (.docx)
              </button>
              <button type="button" className="primary" disabled={exporting || validatingTemplate} onClick={() => void generate('telugu')}>
                <span aria-hidden="true" lang="te">తె</span>Download Telugu (.docx)
              </button>
            </div>
            {(exporting || validatingTemplate || message) && <p className="export-feedback" role="status">
              {exporting ? 'Preparing your download…' : validatingTemplate ? 'Checking the selected Word template…' : message}
            </p>}
          </section>
          <section className="panel" aria-labelledby="typing-stamp-heading">
            <h2 id="typing-stamp-heading">Typed By stamp</h2>
            <label className="typing-stamp-toggle">
              <input type="checkbox" checked={includeTypingStamp} onChange={event => dispatch({ type: 'manual', key: 'includePreparedBy', value: event.target.checked ? 'true' : '' })} />
              Include Typed By stamp
            </label>
            {includeTypingStamp && <div className="typing-stamp-fields">
              <label>Name<input placeholder="Enter name" type="text" value={typingDetails.typingStampName} onChange={event => editTypingDetail('typingStampName', titleCasePlaceName(event.target.value, true))} /></label>
              <label>Place (optional)<input placeholder="Enter place" type="text" value={typingDetails.typingStampPlace} onChange={event => editTypingDetail('typingStampPlace', titleCasePlaceName(event.target.value, true))} /></label>
              <Input field={{ id: 'typingStampMobile', label: 'Mobile number', type: 'tel' }} value={typingDetails.typingStampMobile} onChange={value => editTypingDetail('typingStampMobile', value)} />
            </div>}
          </section>
        </div>}

        {step === 9 && isPartition && <PartitionPreview state={state} source={activeTemplateSource} />}
        {step === 10 && !partitionCashActive && <section className="panel reference-plan-step">
          <div className="plan-download-actions">
            <button type="button" disabled={exporting} onClick={() => void generatePlanPdf()}>{exporting ? 'Preparing…' : 'Download plan PDF'}</button>
            {message && <p role="status">{message}</p>}
            {!!planPdfErrors.length && <div role="alert"><ul>{planPdfErrors.map(error => <li key={error.id || error.message}>{error.message} {error.id && <button type="button" onClick={() => {
                const owner = draft.partitionData?.schedules.find(schedule => schedule.partIds.includes(error.id!));
                if (owner) dispatch({ type: 'partition-select-schedule', id: owner.id });
                dispatch({ type: 'active-property', id: error.id! });
              }}>Open {planLabel(error.id)} in editor</button>}</li>)}</ul>
              <button type="button" disabled={exporting} onClick={() => void generatePlanPdf()}>Retry plan PDF</button>
            </div>}
          </div>
          {!isPartition && <div className="plan-schedule-tabs">{propertyIds.map((id, index) => <button key={id} className={id === activePropertyId ? 'primary' : ''} onClick={() => dispatch({ type: 'active-property', id })}>Schedule {index + 1}</button>)}</div>}
          <GuidedReferenceStep key={`${step}:${draft.id}:${activePropertyId}`} draftId={draft.id} scheduleId={activePropertyId} theme={theme}
            seed={activePlanSeed} doc={activePlanDraft}
            selected={isActivePlanSelected}
            onChange={doc => {
              setStep13PlanDrafts(old => ({ ...old, [activePropertyId]: doc }));
              invalidateGuidedAttachments([activePropertyId]);
            }}
            onUse={svg => {
              setSelectedPlanSvgs(old => ({ ...old, [activePropertyId]: svg }));
              setStep13PlanSelectedSvgs(old => ({ ...old, [activePropertyId]: svg }));
            }} />
        </section>}

        </div>}
        {step >= 0 && step <= 7 && <TemplatePlacementFallback />}
        {step === 0 && <section className="setup-summary" aria-label="Selection summary">
          <h2>Your selection</h2>
          <div><button type="button" onClick={() => locateSetup('setup-instrument')}>Deed type<span>{deedDefinition.label || 'Deed type not selected'}</span><small className="setup-edit-label">Edit deed type ↗</small></button>
          <button type="button" onClick={() => locateSetup('setup-variant')}>Sub Deed Type<span>{setupFormLabel}</span><small className="setup-edit-label">Edit sub deed type ↗</small></button>
          <button type="button" onClick={() => locateSetup(partitionCashActive ? 'setup-partition' : 'setup-property-title')}>{setupScheduleLabel}<span>{partitionCashActive ? 'Cash settlement · No property allotted' : setupPropertyLabel}</span><small className="setup-edit-label">Edit {partitionCashActive ? 'allotment' : 'property type'} ↗</small>{municipalGift && setupCategory && !MUNICIPAL_GIFT_CATEGORIES.includes(setupCategory) && <small>Choose a supported property type</small>}</button></div>
        </section>}
        </FieldIssues.Provider>
        {step >= 0 && step < 9 && followingStep && <div className="workflow-forward">
          <button type="button" className="workflow-next" onClick={() => {
            setContinuedSteps(previous => previous.has(feedbackStep) ? previous : new Set(previous).add(feedbackStep));
            goto(followingStep.id);
          }}>{`Continue to ${followingStep.label} →`}</button>
        </div>}
      </main>
    </div>}
  </div></TemplatePlacementSurface>;
}
