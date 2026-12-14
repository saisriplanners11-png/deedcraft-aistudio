# Sale v14 integration

Approved source: `SALE DEED FINAL (3).docx`, retained byte-for-byte as
`structured-templates/sale-deed-v14.docx`, SHA-256
`e007d5376175d9d380c3c82239b03650969a51efcd1890b4a06c89310913f96e`.
The original v13, v12 and earlier immutable assets remain registered.

The built-in Sale default and production library initialization select v14 for
ordinary Sale, Sale through GPA and Sale through AGPA. Old built-in pins refresh
without changing entered facts or attachments. Explicit custom sources remain
selected; a source missing entered v14 facts is rejected rather than dropping them.
Generation metadata is invalidated under preservation version `2026-12-12.6`.

## Entering the new facts

In Step 2, select the property, choose **+ Add document**, and select any of:

| Option | Saved record fields |
| --- | --- |
| Previous Registered Deed | Type, number, execution date, combined SRO selector and separately saved code |
| Earlier Registered Deed | Its own type, number, execution date, SRO and code |
| Historical Joint Acquisition | Other original joint purchasers, original extent, historical vendor share and share extent |
| RERA Registration Details | Certificate number and optional registration date |

Each option supports independent repeated cards, source uploads, editing, deletion,
ordering and saving. The same facts found in a Link Deed upload are editable under
**Historical title and RERA particulars from this Link Deed** in that card. The
original title record stays separate. No current party, current sale allocation or
another property's values are used as historical evidence.

The selected source's own recitals repeat with each record's associated values.
Unused optional recitals, control markers, alternative branches and the review
appendix do not print. RERA uses the same supplied recital in flat title sections.
Missing required particulars identify the schedule and record in validation.

Confirming Party, Consenting Party and Legal Heir capacities use the existing party
cards. The applicable clause prints only when those participants exist, naming the
actual roles and resolving their counts. These roles require no separate checkbox.

## Approved source exceptions

- Historical acquisition shares may appear in their source title-history recital.
  Current sale allocations remain only in operative point 2.
- The printed attorney-to-principal parenthetical is omitted; saved associations,
  principal and attorney identities, authority particulars and declarations remain.
- The two source-removed house annexure total-area rows remain omitted. Individual
  floors, dashboard totals, structure calculations and saved areas are retained.
- Plan attachment handling remains active despite the removed source marker.

The supplied labels and wording were not edited. Aliases, conditional selection,
repetition, dates, currency, emphasis, entered name casing, blank-value cleanup and
stamp pagination execute in the application. Embedded review instructions never
override the master register.

## Verification entry points

- `npm run typecheck` and `npm run build` (includes the v14 download matrix).
- `qa/sale-v14-flow.mjs`: compiler/default routing, 24 source-branch combinations,
  Commercial/Agricultural mappings, optional omissions, independent repeated and
  mixed-property history, seven payment modes, participant capacities, immutable
  hashes and rejection of unsupported or incomplete data.
- `sale-v14.test.ts`: source-record assignment, save/reopen/order, SRO bindings,
  extraction scopes, manual-value precedence and saved-template updates.
- `qa/sale-v14-browser.mjs`: actual form entry, uploads, save/reopen, narrow layout
  and downloaded Word files; accepts `STUDIO_QA_ORIGIN` for production preview.
  Controlled extraction is the default. `SALE_V14_LIVE_EXTRACTION=1` uses the
  configured provider through an isolated local proxy with synthetic evidence;
  `SALE_V14_UPLOAD_ONLY=1` limits that run to source entry and download.
- `qa/sale-v14-library.mjs`: isolated production library initialization, current
  samples, prior-version retention and exact source downloads.
- `qa/sale-v14-render.ps1`: opens the generated source-branch samples in a separate
  hidden Microsoft Word instance and exports PDFs without repairing documents.

The signature renderer retains a paragraph after a nested table, as required by
Word. Each matrix run has its own output directory so document inspection cannot
lock or overwrite a subsequent verification run.

## Completed verification — 14 December 2026

Typecheck and the full build passed, including all 461 tests in 41 files and the
existing deed preservation/download checks. The v14 matrix passed 70 generated
downloads and five rejection cases. Production-preview browser testing passed
32 scenarios: all 30 Sale/property combinations plus options/save/reopen and
upload-to-download checks. Live AI extraction also passed for synthetic evidence
in each of the four new record types, including source-review confirmation.
Microsoft Word opened and exported all 31 final browser downloads without repair;
the resulting 171 pages had no nearly blank pages or text outside page bounds.
The production library test retained v12/v13, selected v14, generated 25 current-rule
samples and served the approved source hash. See `sale-v14-verification.json`.
No production deployment was performed.
