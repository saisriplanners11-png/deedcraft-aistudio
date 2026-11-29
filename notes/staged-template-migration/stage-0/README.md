# Stage 0 — source freeze and implementation baseline

Status: complete for the source/baseline work; no generator or default changes.

## Frozen inputs

Eight DOCX files from the latest ZIP, their original Category 1 source documents, and selected application source files are retained under `frozen/`. The inventory records SHA-256 hashes, exact paragraph text/indices, placeholders/control markers, Category 1 comparisons and current validator diagnostics. Re-running the freeze refuses to replace an existing frozen file with different bytes.

## Category 1 comparison

The eight Category 1 sources remain the base. Most paragraphs remain verbatim; revised paragraphs concern the approved guardian/representative addresses, role/witness captions and bank opening control. The complete before-text is recorded for each revision. This comparison is content evidence, not proof that every template instruction is executable.

## Change ownership

`change-checklist.csv` covers the 17 agreed modification groups. The templates retain approved wording/presentation. Application areas and acceptance cases are identified. Existing implementations must be assessed/reused in Stage 1 rather than duplicated. Individual paragraph and field mappings will be resolved through the Stage 1 contract; none is silently assumed supported. This is not a newly verified total for the historical 96/98-rule inventory.

## Current readiness and unresolved decisions

All eight review sources currently fail the application's replacement gate. The detailed diagnostic list is frozen in inventory.json. Stage 1 must map supported aliases, classify every token as field/condition/repeat/review-only, and reject ambiguous controls. It must not execute arbitrary natural-language instructions or remove approved clauses to satisfy old string checks.

Open contract issues: conditions use descriptive English; optional guardian/entity/floor/typed-by sections need explicit scopes; review appendices must be stripped; Company Act has no existing input/binding; office-address precedence and same-address suppression need deterministic conditions; repeated representatives need their own scoped records. Some current validators require older exact labels/block boundaries. Reconcile these against the approved source semantics, including Sale share/NALA wording, municipal recipient bindings, GPA relationship aliases and Reconveyance structure.

## Default and saved-draft baseline

Bundled defaults: Sale v12, Gift v7, Municipal Gift v4, Release v2, Agreement v5, General/Family GPA v4; Bank Reconveyance v2 and Person-to-Person Reconveyance v1. Registry, loaders and template-family files are snapshotted. Published family defaults can override bundled defaults; their live server values and browser-local saved records are not claimed inspected by this filesystem baseline and must be captured before cutover. Person-to-person Reconveyance has a distinct routing path in template-version-status.ts.

Saved-draft baseline: explicit custom selections remain selected; default-mode drafts resolve current family defaults; generated metadata may be invalidated without clearing entered data. Preserve uploads, manual corrections and record IDs. Test migration using copied fixtures; do not modify user records during planning.

## Stage 1 handoff

Implement the versioned alias/condition/repeat contract and review-block separation, preserving Word runs and source formatting. Resolve each inventory token explicitly and attach a scoped binding or justified control classification. Shared tests must cover empty/partial values, repeated independent records, malformed/unknown controls, source text preservation and no review leakage. Then begin the Sale pilot across ordinary/GPA/AGPA variants. Keep existing defaults active until the planned activation gate.

## Verification performed

ZIP count and names, XML parse, byte identity with current files, Category 1 paragraph differences and hash capture checked. Existing validator diagnostics recorded. No application source, template default or master policy was edited. Runtime and layout checks belong to later implementation stages; no new full-build result is claimed for this documentation-only stage.
