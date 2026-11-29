# Stage 1 — shared structured-template foundation

Status: shared engine implemented; opt-in API only. Existing defaults and saved-data routing are unchanged. The eight review templates are not yet production-ready: deed-specific contracts/adapters are stages 2–8, starting with Sale.

## Implementation

- `structured-template.ts`: version-1 contract, explicit scoped bindings, deterministic present/equality/all/any/not conditions, nested standalone and inline IF/ELSE IF/ELSE, independent record loops and complete-table repetition. Conditions are data, never executable expressions or natural-language evaluation.
- Optional bindings own their entire prefix/suffix (including punctuation and units). Blank values omit that whole field phrase; zero remains entered. Existing literal labels outside a binding must be moved into that owned phrase by the deed adapter. Display strings are prepared using existing date/money/name/contact formatters; this engine does not rewrite saved data.
- Split-run substitution preserves surrounding Word run properties. Numeric character references and apostrophes are normalized without losing their text meaning; entered angle-bracket text is escaped, not reinterpreted as controls.
- Required values, duplicate/missing repeated-record IDs, unknown bindings/conditions, colliding aliases, misplaced controls and unclosed/mismatched branches fail explicitly. Limits constrain depth, repeated records, field size and rendered output.
- `separateStructuredReview` removes only the explicitly marked trailing review appendix, preserving final section geometry. A boundary inside a paragraph/table is rejected. Other review blocks and review-only body highlighting require explicit deed adapters; the engine does not guess and delete paragraphs.
- `structured-template-aliases.ts` catalogs existing saved-field aliases and excludes conflicting aliases. Scope is explicit. Derived values, authority/guardian associations and role-dependent definitions must be supplied by a deed adapter; they are never borrowed from another party or inferred by the generic engine.
- The functions are exported through the existing server template runtime for candidate generation. They are intentionally not wired into the current default renderers or replacement validators in this stage.

## Frozen-source inventory

`token-classification.json` covers all 1,840 template/token pairs in the Stage 0 snapshot: 717 saved-field aliases, 899 derived/scoped binding requirements, 199 source-control requirements, and 25 review-only pairs. These are occurrence-pair counts, not legal-rule counts. A source may use the same token in more than one deed.

The report includes source paragraph indices, alias targets where available, suggested adapter scope and explicit blocking status. Classification is a migration triage report, NOT an executable contract. Descriptive controls and every derived/scoped field still require explicit per-deed definitions and acceptance checks before that deed can be enabled. Unknown controls must never be made valid merely by accepting their names.

`qa/structured-template-inventory.mjs` reproduces the report and verifies Stage 0 hashes for registry/loaders, preservation version and saved-draft selection/update source. The check and the new engine tests are included in the build command. No live publication or user saved-record data was changed or newly inspected.

## Stage 2 handoff — Sale pilot

1. Create a Sale-specific version-1 contract pinned to the frozen Sale source hash. Resolve its tokens explicitly, including calculated fields, principal/attorney records, property branches, share allocations, floor loops and source-only markers.
2. Prepare scoped, presentation-ready records through existing merge/format functions. Preserve per-person/property/record IDs and existing source exceptions.
3. Explicitly select all Sale/GPA/AGPA alternatives and source property blocks; remove review-only material by declared boundaries. Legacy structural markers that lack paired END markers need explicit source-region adaptation, not a guessed generic condition.
4. Reuse the generic engine to evaluate conditions/repeat records, followed by existing deed formatting/layout policies where needed. Avoid duplicate application and template logic that prints a clause twice.
5. Adapt Sale validation to check the resolved contract and protected content. Keep unknown bindings/unsupported structures blocked; do not weaken the existing upload gate globally.
6. Generate ordinary/GPA/AGPA examples for all supported property categories, sparse fields, entities/guardians, repeated records and stamp counts. Visually verify Word output before moving to Release. Do not activate new defaults during the pilot.

## Verification

Twelve focused engine tests cover split runs, branch chains, nested inline conditions, escaped data, required/blank/zero values, complete-table repetition, record isolation, malformed controls, review boundaries and XML character references. TypeScript, production bundle and the full existing regression suite are run alongside these tests. Final results are recorded in the accompanying validation JSON after completion.

Current templates, immutable historical assets, master policy, default registry and saved facts remain unchanged by this stage. This work provides the shared execution foundation; it does not claim the eight source templates now pass publication validation.
