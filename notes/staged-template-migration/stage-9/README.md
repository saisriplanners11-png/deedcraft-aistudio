# Stage 9 structured template release

Local implementation and the clean committed-checkout build were verified on 30-11-2026 at commit b371c0b130e2f1daf41ff58a33e5482cdf1b3e15. This commit is pushed to main. Production verification is recorded separately after cutover.

## Registered sources and execution

Eight immutable Category 1-based DOCX sources are copied byte-for-byte into structured-templates and pinned by structured-template-catalog.json. Historical assets and the Stage 0 ZIP/Category 1 originals remain intact. New identifiers: Sale v13, Release v3, Gift v8, Municipal Gift v5, Agreement v6, General/Family GPA v5, Bank Reconveyance v3 and Person Reconveyance v2.

The production dispatcher reuses the instrument-specific source adapters and dedicated executors. It requires a complete scoped AppState snapshot, verifies its merge values against the compiled snapshot, verifies source/pin hashes and rejects a different deed or bank/person opening. Explicit custom sources retain their independent rendering path. The bridge continues to use application logic for calculations, validation, record isolation, dynamic identity composition and pagination; it does not claim that all historical 96/98 rules are declarative template instructions.

The template-owned structured-template-records.json contract supplies conditional labels for previously unbound organization fields and property-specific flat agreement particulars. Empty fields print no labels. Dates, contact numbers and place names use their established formatters. Organization fields remain active-party-type scoped. Flat agreement particulars use only their own property's saved numbers, dates, offices/codes and floor counts; they do not invent legal clauses or borrow title-link values. Existing Sale DGPA/allotment source recitals remain unchanged.

Primary guardian projection now retains occupation and PAN. Record-scoped guardian wording is applied after general merge values so it cannot be overwritten by a partial projection. Legacy Guardian-executant ward details retain their separate identity/address fields. Multiple bank-company openings use independent organization and representative records. Entered company and representative casing is preserved in opening identities, with later references retaining established presentation.

Generation copies remove the unnecessary forced FLOW OF TITLE page break and keep valuation headings with the following table. Immutable source formatting and legal wording remain authoritative. Separate Section 32A and plan pages remain separate.

## Routing and preservation

The acceptance switch is structured-template-activation.json. It is enabled after local verification. Automatic shared-library seeding runs only in production; isolated tests opt in explicitly. When enabled, bundled defaults map to the new immutable versions. Existing metadata refresh invalidates stale generation manifests while retaining facts, attachments, record IDs, custom selections and edit dates. Person-to-person Reconveyance keeps its separate route.

Library initialization adds immutable source revisions and current-policy samples before saving new active pins. Only the exact previous bundled family defaults advance automatically. An explicitly published custom default or rollback choice remains selected. Rollback of a structured version revalidates the pinned source through its dedicated adapter. No generic uploaded document receives permission to change policy or execute natural-language instructions.

Historical stage baseline JSON files remain frozen. qa/migration-baseline.mjs verifies authorized implementation successors against implementation-hashes.json, while retaining strict hashes for permanent policy, immutable DOCX assets and saved-fact storage sources.

## Verification and deployment

The combined release matrix covers all eight routes and their supported source property prototypes, four organization types across deeds, mixed company casing, complete guardian fields, separate flat agreements, multiple bank companies, compiler manifests, immutable pins and missing scoped snapshots. Routing tests use copied synthetic saved deeds. Isolated API tests exercise source seeding, fresh samples, byte-identical downloads and published custom-default retention.

Live pre-cutover pins were captured read-only from https://deedcraft-aistudio.onrender.com/api/templates in live-before.json. The current production family defaults match the Stage 0 versions. Browser-local user records have not been read or changed; migration uses the existing non-destructive metadata refresh and synthetic copied fixtures.

LibreOffice was downloaded through winget, checksum verified and administratively extracted under tmp/stage9-tools without changing user's Word installation or open documents. The bundled documents renderer produces internal page PNGs/PDFs. Representative basic and multi-party/three-stamp-sheet samples are reviewed before acceptance. XML checks alone do not establish physical pagination.

Local verification: 122 release cases and 18 rejection checks passed. All 422 unit tests across 35 files passed in the final clean committed-checkout build. TypeScript and the final production bundle passed. The isolated API registered eight immutable sources, advanced seven family defaults, generated 125 current-rule samples, verified all eight current-sample endpoints, preserved explicit custom defaults/rollbacks and rejected stale renderer clients. All 2,193 XML/relationship parts parsed across 122 DOCX packages. Representative basic and three-sheet/multi-party documents were rendered and reviewed; blank continued-form pages, repeated identity sections, orphan valuation headings and clipped plural signature captions were corrected. The final Sale captions use source-font borderless cells sized to their containing cell.

Renderer compatibility is separate from the permanent legal-rule version. Current browser requests identify their renderer; stale clients are asked to reload before generation. Read-only metadata inspection is available at /api/templates?metadata=1. Historical source/policy hashes support LF/CRLF-equivalent source text across Windows and Linux; frozen files retain their exact bytes through .gitattributes.

No user facts, uploads or browser-local records have been modified by this migration. Application-side validation, arithmetic and record isolation remain in dedicated executors; this release does not claim a complete rewrite into a generic declarative engine.
