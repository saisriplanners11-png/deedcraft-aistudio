import { GROUPED_SALE_VERSION } from './sale-grouped-version';
import { reconveyanceBindingErrors, reconveyanceTemplateVersion } from './reconveyance';
import { BUILT_IN_TEMPLATE_SOURCE, fillSaleDeed, fillGiftDeed, fillReleaseDeed, fillReconveyanceDeed, fillAgreementSaleGpaDeed, fillGeneralPoaDeed, type DeedTemplateSource, type MergeResult, type Rewrite, type ScheduleMerge } from './docx';
import type { InstrumentId } from './instruments';
import { definitionFor } from './instruments';
import { releaseGate } from './legal-registry';
import { bindTemplateFields, type TemplateFieldData } from './template-field-values';
import { readZip, removeSourceTypingStamp, writeZip } from './docx';
import { sha256 } from './template-library-client';
import { canonicalContract } from './template-fields';
import { DEED_PRESERVATION_VERSION, preservationProfileFor } from './deed-preservation';
import type { AppState } from './logic';
import { renderStructuredRelease, structuredReleaseKeyForVersion } from './structured-template-release';
import { mergeValues } from './merge';
import { structuredDefaultVersion } from './structured-template-routing';

export interface DraftSnapshot {
  /** Complete scoped facts for the structured release; never stored in a manifest. */
  state?: AppState;
  instrumentId: InstrumentId;
  variantId: string;
  snapshotHash: string;
  values: Record<string, string>;
  schedules: ScheduleMerge[];
  unresolvedWarnings: string[];
  rewrites?: Rewrite[];
  templateFieldData?: TemplateFieldData;
}
export interface CompiledDeed {
  snapshot: DraftSnapshot;
  templateVersionId: string;
  ruleVersion?: string;
  templateSource?: DeedTemplateSource;
  allowIncomplete?: boolean;
}
export interface GenerationManifest {
  preservationVersion?: string;
  instrumentId: InstrumentId;
  definitionVersion: string;
  templateVersionId: string;
  ruleVersion?: string;
  inputSnapshotHash: string;
  unresolvedWarnings: string[];
  outputHash?: string;
  templateHash?: string;
  schemaHash?: string;
  packageHash?: string;
}

export function compileDeed(snapshot: DraftSnapshot, templateSource: DeedTemplateSource = BUILT_IN_TEMPLATE_SOURCE, allowIncomplete = false): CompiledDeed {
  if (!allowIncomplete && snapshot.values['Minor Representation Complete'] === 'false') throw new Error(snapshot.values['Minor Representation Errors'] || 'Complete minor guardian details and court permission for each minor executant before generating the deed.');
  if (!allowIncomplete && snapshot.instrumentId === 'reconveyance') {
    const errors = reconveyanceBindingErrors(snapshot.values);
    if (errors.length) throw new Error(errors.join(' '));
  }
  const gate = releaseGate(snapshot.instrumentId, snapshot.variantId);
  if (!gate.ready || !gate.reference?.templateVersionId) throw new Error(gate.reasons.join(' '));
  preservationProfileFor(snapshot.instrumentId, snapshot.variantId);
  if (!allowIncomplete && snapshot.instrumentId === 'sale' && snapshot.values['Sale Document Mode'] && snapshot.values['Sale Document Mode'] !== 'ordinary') {
    for (const tag of ['G.P.A.Doct.No.', 'G.P.A.Doct.Date', 'Authority SRO', 'Authority SRO Code']) if (!snapshot.values[tag]) throw new Error('Complete the sale authority details before generating the deed.');
  }
  const legacyVersion=snapshot.instrumentId === 'reconveyance' ? reconveyanceTemplateVersion(snapshot.values['Mortgage Party Mode'] !== 'person-to-person') : gate.reference.templateVersionId;
  return { snapshot, templateSource, allowIncomplete, templateVersionId: templateSource.kind === 'library' ? templateSource.versionId : templateSource.kind === 'custom' ? `custom:${templateSource.hash}` : snapshot.state?structuredDefaultVersion(legacyVersion):legacyVersion, ruleVersion: definitionFor(snapshot.instrumentId).dutyRuleSetId };
}

export async function renderArtifact(
  compiled: CompiledDeed,
  format: 'docx',
  templateSource: DeedTemplateSource = compiled.templateSource || BUILT_IN_TEMPLATE_SOURCE,
): Promise<{ result: MergeResult; manifest: GenerationManifest }> {
  if (format !== 'docx') throw new Error('Only DOCX rendering is approved at this time.');
  if (compiled.snapshot.instrumentId === 'sale' && compiled.snapshot.state?.saleFlow === 'grouped') {
    const { renderGroupedSale } = await import('./sale-grouped-template');
    const output = await renderGroupedSale(compiled.snapshot.state);
    return { result: output.result, manifest: { preservationVersion: DEED_PRESERVATION_VERSION, instrumentId: 'sale', definitionVersion: definitionFor('sale').version, templateVersionId: GROUPED_SALE_VERSION, templateHash: (await import('./sale-grouped-source')).GROUPED_SALE_HASH, inputSnapshotHash: compiled.snapshot.snapshotHash, unresolvedWarnings: compiled.snapshot.unresolvedWarnings } };
  }
  if (compiled.snapshot.instrumentId === 'partition') {
    if (!compiled.snapshot.state) throw Error('Partition generation requires the complete saved draft.');
    const { renderPartitionDeed, PARTITION_SOURCE_HASH } = await import('./partition-template');
    const bytes = templateSource.kind === 'built-in' ? undefined : await (await import('./docx')).templateBytes(templateSource);
    const result = await renderPartitionDeed(compiled.snapshot.state, bytes, compiled.allowIncomplete);
    return { result, manifest: { preservationVersion: DEED_PRESERVATION_VERSION, instrumentId: 'partition', definitionVersion: definitionFor('partition').version, templateVersionId: compiled.templateVersionId, templateHash: bytes ? await sha256(bytes) : PARTITION_SOURCE_HASH, inputSnapshotHash: compiled.snapshot.snapshotHash, unresolvedWarnings: compiled.snapshot.unresolvedWarnings } };
  }
  if (!['release', 'reconveyance', 'sale', 'gift', 'agreement_of_sale', 'power_of_attorney'].includes(compiled.snapshot.instrumentId)) throw new Error('No approved renderer is registered for this instrument.');
  const structuredVersion=templateSource.kind==='library'?templateSource.versionId:templateSource.kind==='built-in'?compiled.templateVersionId:undefined;
  if(structuredVersion && structuredReleaseKeyForVersion(structuredVersion)){
    const {TEMPLATE_VERSIONS}=await import('./legal-registry');
    const registered=TEMPLATE_VERSIONS.find(version=>version.id===structuredVersion)!;
    if(registered.instrumentId!==compiled.snapshot.instrumentId)throw Error('The selected structured template belongs to another deed.');
    if(templateSource.kind==='library' && templateSource.hash!==registered.sha256)throw Error('The structured template pin failed its integrity check.');
    const state=compiled.snapshot.state;
    if(!state)throw Error('The structured template requires the complete scoped draft snapshot. Reload the draft and retry.');
    if(JSON.stringify(mergeValues(state))!==JSON.stringify(compiled.snapshot.values))throw Error('The scoped draft and generation values disagree. Refresh the draft before generating.');
    if(templateSource.kind!=='built-in' && templateSource.fieldContract?.fields.length)throw Error('This immutable structured release does not accept a changed field contract. Use an explicitly configured custom template.');
    const output=await renderStructuredRelease(state,structuredVersion,templateSource.kind==='library'?templateSource.bytes:undefined);
    const templateHash=registered.sha256;
    return {result:output.result,manifest:{preservationVersion:DEED_PRESERVATION_VERSION,instrumentId:compiled.snapshot.instrumentId,definitionVersion:definitionFor(compiled.snapshot.instrumentId).version,templateVersionId:structuredVersion,templateHash,ruleVersion:compiled.ruleVersion,inputSnapshotHash:compiled.snapshot.snapshotHash,unresolvedWarnings:compiled.snapshot.unresolvedWarnings}};
  }
  const first = compiled.snapshot.schedules[0];
  if (!first) throw new Error('At least one property schedule is required by the Sale template.');
  const binding = bindTemplateFields(templateSource.kind === 'built-in' ? undefined : templateSource.fieldContract, compiled.snapshot.templateFieldData || { records: [], values: {} }, compiled.snapshot.values, compiled.snapshot.schedules, compiled.snapshot.rewrites || []);
  if (binding.errors.length && !compiled.allowIncomplete) throw new Error(binding.errors.join(' '));
  if (templateSource.kind !== 'built-in' && templateSource.fieldContract?.fields.length && !compiled.snapshot.templateFieldData) throw new Error('Template field values are missing from this draft snapshot.');
  const result = compiled.snapshot.instrumentId === 'release'
    ? await fillReleaseDeed({ ...binding.values, 'Release Variant': compiled.snapshot.variantId }, binding.rewrites, binding.schedules, templateSource, compiled.allowIncomplete)
    : compiled.snapshot.instrumentId === 'reconveyance'
    ? await fillReconveyanceDeed(binding.values, binding.rewrites, binding.schedules, templateSource, compiled.allowIncomplete)
    : compiled.snapshot.instrumentId === 'power_of_attorney'
    ? await fillGeneralPoaDeed({ ...binding.values, 'Poa Variant': compiled.snapshot.variantId }, binding.rewrites, binding.schedules, templateSource, compiled.allowIncomplete)
    : compiled.snapshot.instrumentId === 'agreement_of_sale'
    ? await fillAgreementSaleGpaDeed({ ...binding.values, 'Agreement Possession Variant': compiled.snapshot.variantId }, binding.rewrites, binding.schedules, templateSource)
    : compiled.snapshot.instrumentId === 'gift'
    ? await fillGiftDeed({ ...binding.values, 'Gift Variant': compiled.snapshot.variantId }, binding.rewrites, binding.schedules, templateSource, compiled.allowIncomplete)
    : await fillSaleDeed(binding.values, first.variant, binding.rewrites, binding.schedules, templateSource);
  {
    const entries = await readZip(new Uint8Array(await result.blob.arrayBuffer()));
    const document = entries.find(entry => entry.name === 'word/document.xml')!;
    let xml = new TextDecoder().decode(document.data);
    const originalXml = xml;
    xml = removeSourceTypingStamp(xml);
    for (const marker of binding.markers) {
      const encoded = marker.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      if (!xml.includes(encoded)) throw new Error('A configured field was discarded by a generated section. Move its placeholder to a standalone paragraph in the template.');
      xml = xml.split(encoded).join('');
    }
    if (xml !== originalXml) {
      document.data = new TextEncoder().encode(xml);
      result.blob = new Blob([await writeZip(entries) as any], { type: result.blob.type });
    }
  }
  const schemaHash = templateSource.kind === 'library' ? templateSource.schemaHash : templateSource.kind === 'custom' ? await sha256(new TextEncoder().encode(canonicalContract(templateSource.fieldContract))) : undefined;
  const templateHash = templateSource.kind === 'custom' ? await sha256(templateSource.bytes) : templateSource.kind === 'library' ? templateSource.hash : undefined;
  const packageHash = templateSource.kind === 'library' ? templateSource.packageHash : templateSource.kind === 'custom' ? await sha256(new TextEncoder().encode(templateHash + ':' + schemaHash + ':custom-fields-1')) : undefined;
  return {
    result,
    manifest: {
      preservationVersion: DEED_PRESERVATION_VERSION,
      instrumentId: compiled.snapshot.instrumentId,
      definitionVersion: definitionFor(compiled.snapshot.instrumentId).version,
      templateVersionId: templateSource.kind === 'library' ? templateSource.versionId : templateSource.kind === 'custom' ? `custom:${templateSource.hash}` : compiled.templateVersionId,
      templateHash, schemaHash, packageHash,
      ruleVersion: compiled.ruleVersion,
      inputSnapshotHash: compiled.snapshot.snapshotHash,
      unresolvedWarnings: compiled.snapshot.unresolvedWarnings,
    },
  };
}

export function validateTemplateContract(instrumentId: InstrumentId, availableBindings: string[]): string[] {
  const definition = definitionFor(instrumentId);
  const available = new Set(availableBindings);
  return definition.templateBindings.filter(binding => !available.has(binding.placeholder)).map(binding => `Missing template placeholder: ${binding.placeholder}`);
}
