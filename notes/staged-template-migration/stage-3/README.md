# Stage 3 — Release candidate pilot

Scope: the frozen updated Release draft, built on its Category 1 source, for Family Release and Co-owner Release. This stage prepares an opt-in candidate; it does not publish or activate a default, alter immutable Word assets, change master policy, or migrate user saved deeds.

Frozen input: `Release Deed - Structured Template - New Additions Highlighted.docx`, SHA-256 `5c11ad6ecc3a14255ec25fb87c1d0937b37ca811bfe7a0fde928c51cd4cb2789`. The source has 456 paragraphs and 250 distinct token spellings. These are source inventory counts, not legal-rule counts.

## Work split

- Adapter agent: candidate-specific source adaptation and rendering entry point.
- QA agent: both variants, all eight property variants, independent records, sparse values and rejection cases.
- Audit agent: read-only source/policy comparison and independent implementation review.
- Coordinator: integration, baseline comparison, full build/typecheck and acceptance reporting.

The agents share the same workspace and own separate files. `baseline.json` records the pre-Stage-3 source hashes, including the previously implemented Sale pilot. Earlier uncommitted work is retained.

## Architecture boundary

This candidate is a compatibility bridge. Stage 1's structured engine handles explicitly declared catalogue exclusions; the remaining legacy slots are retained as literal bindings for the dedicated Release executor. That executor still owns semantic record repetition, dynamic identities, named relationships, share arithmetic, portions, formatting and pagination. This stage does not claim that every Release rule or dynamic clause has moved to a fully declarative template contract. Candidate-local adaptations are checked independently and do not relax the general upload validator.

## Release protections

Released/received rights are property-scoped and attached to stable party IDs. Preserve entered fractions/percentages and optional partial allocations. Never interpret ordinary ownership percentages as released rights, infer equal rights, or present an incomplete set of shares as a complete aggregate. Keep whole-property and released floor/land areas distinct, and preserve each floor's own entered structure details.

The approved source supports paid releases. Keep entered whole-property value separate from consideration for the released rights; do not calculate either money value from a fraction. Payments, link deeds, amendments and enclosures retain their own records and supplied values.

The generation copy adapts recognized source aliases to the existing strict Release gate, removes the duplicate subject-house suffix from the assessment point, and retains paired/unpaired tax identifiers through property-scoped values. Whole and released floors use separate recognized source prototypes. A candidate-only row marker binds each released annexure roof description to the matching structure record, with count/collision checks; no global cleanup rewrites entered boundaries. Local-authority wording has an explicitly owned optional phrase so blank place values leave no empty jurisdiction clause.

Family relationships refer to named releasor/releasee IDs. Co-owner Release retains its own recital. Organisation/minor/guardian details remain isolated. Signature captions resolve party roles/counts without adding names, with witness numbers 1 and 2 retained. Apply the latest permanent entered-casing policy in the opening identities despite the source's older uppercase review hint.

The existing entity composer and review source do not cover every optional dashboard field. The candidate rejects entered active entity fields with confirmed missing output support, naming the party and missing bindings while retaining saved values. Inactive fields from a previous party type do not block output. Reviewed source wording/bindings are still required before those cases can generate; this stage does not claim complete dashboard-field coverage.

The same protection applies to confirmed unsupported guardian occupation/PAN fields for minor releasors, and extra ward identity fields in legacy Guardian-releasor mode. The candidate reports the party and unsupported fields instead of dropping them. Extending those executors/bindings remains necessary for unrestricted coverage; complete supported guardian and court records continue through the existing Release renderer.

## Acceptance and rollout

Implementation, test results, architecture limits and any outstanding items are recorded in `checks.json`; candidate cases and hashes are recorded in `validation.json` after successful generation. `audit.md` records independent findings. Synthetic generated DOCX files are internal QA artifacts, not visually approved default templates.

The final candidate matrix covers 34 positive cases (including both Release variants across eight property variants) and seven explicit rejection checks. The optional Typed By wrapper is also checked for one appended block, grouped mobile, invalid-input rejection and unchanged input state. `package-check.json` records that every XML/relationship part parses in all 35 generated/source packages. These structural and content checks do not establish the physical layout of printed pages.

Final verification recorded on 29-11-2026: TypeScript and the full production build/regression matrix passed, including 408 tests across 29 test files. The final baseline check confirms the policies, default routing, saved-draft sources, legacy executors, Sale pilot and all frozen template/Category 1/ZIP bytes remain unchanged. Stage 3 is not fully accepted for rollout: visual page inspection, unsupported source-field coverage and complete declarative execution remain outstanding.

Visual acceptance remains a separate gate. Stage 2's packaged renderer failed because LibreOffice is unavailable, and Word PDF exports stalled for candidate and existing-default samples. This stage does not restart Word or close user documents to bypass that blocker. XML/structural assertions do not constitute rendered-page inspection. Do not claim visual acceptance or publish the candidate without successful rendering and inspection.

The remaining deed pilots and final default/version registration still follow the staged plan. Stage 4 is Gift Settlement and is not started automatically here.
