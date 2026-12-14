# Sale v15 integration

Default source: SALE DEED FINAL(1).docx, SHA-256 7f625dab7a8043a61b5636f422406be2ae5cf481e4bdfcf481677cd729c9ed71. The supplied bytes are retained unchanged in structured-templates/sale-deed-v15.docx. V14 and all older assets remain.

V15 uses the source paragraph-based declaration/signature layout without table reconstruction, generic emphasis resets or regenerated typing-stamp styling. Literal source punctuation, font properties, bolding, spacing, alignment and the Webdings telephone symbol are retained. Only bindings, control markers, applicable role choices, optional omission, and previously approved data/party rules are resolved. The review appendix is excluded.

Select Sale with Undivided Share and enter the existing optional Executant percentage per property. Complete Historical Joint Acquisition in Step 2 for that property: original joint purchasers, original acquired extent, historical vendor share and historical share extent. Current transaction percentages do not establish those historical facts. Missing historical particulars are reported before download; no other current party's identity or property extent is substituted. Blank shares and other Sale options omit the historical recitals. Current allocations use the original source point 2 paragraph and its formatting, with blank sides omitted. Saved shares are retained when switching options.

GPA/AGPA declaration uses the new source As ... of line, with the holder label bound without an extra OF. Additional-party signature captions resolve the existing source role choices only when such parties participate. The optional Typed By block is stored as its original paragraph prototype in the Word package, then filled and appended after plans by the common download path.

Verification entry points: qa/sale-v15-flow.mjs, qa/sale-v15-browser.mjs, sale-v15.test.ts. The production build retains v14 regressions pinned to the retained v14 source and adds v15 coverage.

Completed verification: typecheck and full production build passed, including 43 test files / 467 tests. V15 has 39 focused Word downloads plus 8 Commercial/Agricultural cases, four browser downloads, 37 synthetic Word files opened and exported without repair, and a successful production-library initialization with 25 current-policy samples. All prior build regressions passed. Implementation remains local; no push or deployment performed for this update.

Fidelity correction (14-12-2026): generated v15 removes review highlight/shading per user request; immutable uploaded asset retained. Source role casing is restored after grammar resolution, operative section heading remains 3, composite assessment pairs do not append the schedule bearing number twice. QA now asserts signature/witness paragraph properties, no extra tables/lines, regular consideration amounts, source punctuation and colour removal. Preservation 2026-12-14.3.
