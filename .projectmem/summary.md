# projectmem - bagan-taekwondo

_Last updated: 2026-12-09_

## Project purpose
Deterministic, auditable, explainable draw system for Taekwondo tournaments (prestasi and semi-prestasi, Kyorugi and Poomsae): intake, validation, pooling, brackets, byes, seeds, contingent separation, explainability, a review/editing web UI, and PDF/XLSX export.

## Recent issues
- [DONE] #0001 The Node dev launcher reports exit null when a setup command cannot spawn, hiding the operating system error. [scripts/dev.mjs:68] -> sh scripts/test-dev-setup.sh passes with a missing Docker executable and with a simulated build failure. It checks the diagnostic, exit status, and that migrations stop. (fixed)
  - Partial attempt: Setup commands now print the spawn error, signal, or exit status. The PowerShell launcher propagates the shared setup result; verification is pending.
- [DONE] #legacy_f22a Legacy issue: fix(bracket): revert half-pixel line snapping, it broke the row join -> fix(bracket): revert half-pixel line snapping, it broke the row join (fixed)
- [DONE] #legacy_f03a Legacy issue: fix(session): let a swap/move that degrades quality proceed with a reason -> fix(session): let a swap/move that degrades quality proceed with a reason (fixed)
- [DONE] #legacy_d53c Legacy issue: fix(bracket): propagate the pill recentering up every round, not just leaves -> fix(bracket): propagate the pill recentering up every round, not just leaves (fixed)
- [DONE] #legacy_c4a3 Legacy issue: fix(bracket): equalize row spacing across matches within a pool -> fix(bracket): equalize row spacing across matches within a pool (fixed)
- [DONE] #legacy_be4d Legacy issue: fix(test): update stale fingerprint invariant for the global numbering change -> fix(test): update stale fingerprint invariant for the global numbering change (fixed)
- [DONE] #legacy_bb6b Legacy issue: fix(bracket): leaf elbow targets the real "No." pill again, not a recomputed midpoint -> fix(bracket): leaf elbow targets the real "No." pill again, not a recomputed midpoint (fixed)
- [DONE] #legacy_af4e Legacy issue: fix(export): an arena/day document lists categories in the web's own order, not the schedule's -> fix(export): an arena/day document lists categories in the web's own order, not the schedule's (fixed)
- [DONE] #legacy_a6f2 Legacy issue: fix(bracket): draw the name-row underline on canvas, matching the elbow lines exactly -> fix(bracket): draw the name-row underline on canvas, matching the elbow lines exactly (fixed)
- [DONE] #legacy_96c4 Legacy issue: fix(bracket): fix the x-coordinate a bye row reports, which collapsed its parent's elbow -> fix(bracket): fix the x-coordinate a bye row reports, which collapsed its parent's elbow (fixed)
- ...and 6 older fixed issues not shown (`pjm search`, or `get_issue(issue_id)` via MCP)

## Decisions
- Both local launchers use scripts/dev.mjs for setup. The Windows wrapper retains its three service windows; --setup-only runs provisioning independently.

## Notes
- feat(bracket): diagonal funnel connector instead of a right-angle elbow
- feat(session): filter the web bagan view to one arena/day slot, matching the PDF export
- style: trim redundant sesi intro text, enlarge slot label, widen PDF name/contingent columns
- feat(bracket): collapse a bye pairing to a single row, add a Simpan confirmation button

## Key files
- `apps/web/components/BracketView.tsx`
- `apps/web/app/globals.css`
- `apps/api/src/revision/revision-read.controller.ts`
- `apps/web/app/tournaments/[id]/draws/[drawRunId]/page.test.tsx`
- `apps/web/app/tournaments/[id]/draws/[drawRunId]/page.tsx`
- `apps/web/app/tournaments/[id]/jadwal/page.tsx`
- `apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx`
- `apps/web/components/ExportPanel.tsx`
- `apps/web/lib/api.ts`
- `packages/export/src/pdf/compact-bracket-svg.ts`
- `packages/export/src/pdf/semi-prestasi-compact.test.ts`
- `packages/export/src/pdf/semi-prestasi-compact.ts`
- `packages/db/src/command-quality.db.test.ts`
- `apps/web/components/BracketView.test.tsx`
- `packages/export/src/model.ts`
- `packages/export/src/schedule.ts`
- `packages/export/src/semi-prestasi.test.ts`
- `scripts/dev.mjs`
- `scripts/test-dev-setup.sh`
- `fixtures/rulesets/piala-gubernur-2026.provisional.json`

## Open questions
- None logged yet.
