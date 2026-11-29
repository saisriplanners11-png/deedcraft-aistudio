# Stage 2 — Sale candidate pilot

Candidate version: `sale-structured-pilot-1`. This is an opt-in migration pilot, not a published/default revision. The frozen eight-file ZIP, Category 1 files, historical Word assets, default routing and saved deeds are unchanged.

## Implementation

`sale-template-pilot.ts` accepts only the exact frozen Sale DOCX with SHA-256 `ad5c7152db5e8bc0445fba71071f94b327caf1d3cea00cf3497671ce93a7cc55`. Changed uploads fail before adaptation; they require a reviewed/versioned adapter. It retains the Word package and modifies the generation copy's document body only.

The source adapter declares the unpaired review regions, uses Stage 1's compiler to exclude the capacity and typing catalogues, separates the explicitly marked review appendix, removes review highlighting and property labels, and adapts the floor prototype to the existing styled floor-row executor. The source's actual Sale, GPA, AGPA, title, operative, property, valuation and closing branches remain available. It removes the review allocation prototype before the existing executor inserts entered allocations once at operative point 2, restoring the following source numbers first.

The source is validated with the existing Sale gate. Only two already implemented record bindings (payment UTR and property landmark relation) are declared in the candidate's validation catalogue. This does not broaden the ordinary upload gate or permit arbitrary unknown fields. The candidate source is an internal bridge; use `renderSaleTemplatePilot`, not generic custom-field binding/publication, to execute it.

The source's older uppercase-opening metadata is overridden in the generation copy by the later 21-11-2026 master clarification: preserve entered opening-name casing and use spaced Title Case later. Source prose cannot reverse that explicit permanent policy.

`renderSaleTemplatePilot` prepares existing scoped merge values and independent party, attorney, property, title, amendment, enclosure, payment and structure records. It checks authority/property/guardian requirements, invokes the existing Sale executor, rejects unresolved output fields and preserves saved state. Rendering values remove repeated Village/Mandal suffixes while leaving stored input unchanged. Optional plans and a validated Typed By stamp can be appended with the existing registration-attachment pipeline.

The flat supplemental agreement date was present in the review source but missing from dashboard fields. `supplementalDocDate` now has its own optional date input and `Supplemental Agreement Date` binding. It uses the existing property-scoped save/restore and date formatting path; it never borrows the original title or development date. Existing default Word source files are untouched.

## Ownership and limits

This is deliberately a compatibility bridge: wording comes from the updated source for its main branches, while existing application executors still own dynamic entity/guardian identities, optional share insertion, floors, calculations, formatting and stamp pagination. Stage 1's generic engine does not yet replace all those executors with a fully declarative Sale contract. The retained binding audit includes catalogue slots as well as generated slots; it is not a legal-rule count.

The implementation is exposed through the template runtime only. There is no new default registration, publication, dashboard template selection or saved-draft migration in this stage. Production cutover remains Stage 9 after the remaining deed pilots and final checks. Live published pins and browser saved deeds must be captured again before that cutover.

## Verification and review

`qa/sale-template-pilot.mjs` is part of the build. It generates all 24 combinations of three Sale modes and eight supported property variants, plus multiple parties/properties, sparse fields, entities, guardians, separate flat agreements, repeated title/payment records and one/three stamp sheets. It checks source integrity, output controls, review-highlight removal, data isolation, grouped contacts, authority rejection, agreement date independence and saved-state immutability. `sale-template-pilot.test.ts` checks package-part fidelity and property-scoped date save/restore.

Generated synthetic examples and internal Word/PDF/PNG layout evidence are under `tmp/sale-template-pilot`. `validation.json` records candidate hashes and case results. `checks.json` records final build/typecheck/layout status after completion. These examples contain fictitious people and properties.

The next planned stage is Release. This stage does not start it automatically.

## Outstanding acceptance gate

Visual Word pagination acceptance is **pending**, so Stage 2 is not fully signed off. The packaged renderer failed because LibreOffice is not installed. A separate hidden Word instance stalled; a read-only export attempt using the existing instance also stalled. The export scripts were stopped; existing user documents were not edited or closed. There are no rendered PDFs/PNGs to claim as accepted. Do not publish this candidate or claim visually verified stamp pagination until that gate is completed. The included export/inspection helpers can reproduce the checks when Word export is available.
