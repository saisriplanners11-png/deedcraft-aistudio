# Application display language

The toolbar switch selects English or Telugu and stores the preference under
`deedcraft-ui-language`. Same-origin application windows and the embedded plan
receive preference changes through the browser storage event. English is the
default when there is no saved preference.

`ui-language/te.json` is the bundled static catalogue. Telugu UI copy was initially
machine translated; `te-overrides.json` contains reviewed domain terminology and
preferred wording. `node qa/ui-language-catalogue.mjs` checks static coverage.
The explicit development-only `--translate` command refreshes missing static
source strings. It is never run by the application or during a production build.
No entered values or uploaded documents are sent for UI translation.

The Vite JSX runtime routes native elements through a React presentation boundary.
It translates text captions and accessible descriptions. It retains control
values, option values (including implicit option values), handlers, keys and refs.
Unknown content is preserved. Dynamic captions use bounded literal matching,
without regular-expression backtracking. Input and textarea values are never
translated. Components are not remounted when the language changes.

SVG drawings, document sheets and generated schedule previews are excluded.
Use `translate="no"` on any new document/source-content surface. Word templates,
deed output language choices, legal wording, dates, identifiers and saved draft
formats remain governed by their existing implementations and master rules.

The browser regression covers deed option values, workflow captions, entered
values across switches, language persistence, cross-app updates, keyboard use,
toolbar placement, mobile navigation and header/footer colors. Unit regressions
cover historical bilingual choices, unknown identifiers and quotations, dynamic
placeholders and display-only amount wording.
