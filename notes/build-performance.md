# Production build performance

`npm run build` runs the complete original 47-stage production gate using
`qa/build-stages.json`. No regression cases were removed or moved out of Render.
The manifest preserves the original commands, including the single-worker
Vitest suite. Inventory, pilot/baseline checks and runtime compilation retain
their original ordering. Only the independent later QA scripts may overlap;
Vitest starts after all of them have passed.

The QA subprocesses reuse the runtime freshly built in this invocation. They
do not reuse a previous deployment's test results. Each script still runs in
its own process, with its own mutable state and existing fixture outputs.

The runner chooses at most two QA processes, falling back to one when fewer
than two CPUs or less than 3 GiB system memory are reported. Set
`BUILD_QA_WORKERS=1` to compare sequential execution or reduce memory pressure;
`BUILD_QA_WORKERS=2` explicitly requests two. Actual Render CPU quotas can differ
from host reports, so compare the recorded timings before changing this setting.

Every stage logs its start, result and elapsed time. A failed stage prevents
later stages from starting; already running peers finish, and the build exits
unsuccessfully. `tmp/build-performance/latest.json` records completed stages,
their exit codes, total elapsed time and the selected concurrency. Timings are
also printed in Render logs, including the eight slowest stages.

Node ZIP operations use the native codec directly, avoiding per-part web stream
allocation. Browser ZIP operations keep their existing implementation. Template
bytes, output rules and the preservation version are unchanged. The existing
exact implementation hash transition in `notes/sale-grouped-baseline.json` was
updated for this reviewed `docx.ts` change; historical hashes remain retained.

The inspected Render deployment `dep-dcj5vbmgekts738ses6g` took 12m 56s:
frontend compilation 12.26s, post-frontend runtime/Word QA about 10m 5s,
and 551 unit tests 112.65s. A local 16-document generation/text-read benchmark
measured 4.27s before and 3.81s after the native codec change (about 11% faster).
This is not a measurement of the new full Render deployment. Its improvement
must be verified on Render; concurrency depends on the build machine.

Full local verification: `npm run typecheck` passed; `npm run build` passed all
47 stages and 554 tests in 471.82 seconds (7m 52s), with two QA workers.
This local duration is not a same-machine comparison against the earlier Render
deployment. Per-stage results are in `tmp/build-performance/latest.json`.
