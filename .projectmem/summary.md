# projectmem - bagan-taekwondo

_Last updated: 2026-12-11_

## Project purpose
Deterministic, auditable, explainable draw system for Taekwondo tournaments (prestasi and semi-prestasi, Kyorugi and Poomsae): intake, validation, pooling, brackets, byes, seeds, contingent separation, explainability, a review/editing web UI, and PDF/XLSX export.

## Recent issues
- [OPEN] #0010 Undo BYE masih gagal; pool kosong tersembunyi, gabungan BYE tidak dikenali dari provenance, dan move lintas kategori ditolak. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] (open)
  - Partial attempt: Found merge marker write condition inverted; persist marker correctly, split by provenance, show empty pools toggle, and support pool sizes beyond two. pnpm typecheck passes; behavior not test-run. [packages/db/src/command-repository.ts]
- [OPEN] #0006 Poomsae semi-prestasi bracket pools split by Taeguk and ignore weight; proposal requires nearest age, belt, weight, height grouping [fixtures/rulesets/generate_2026_provisional.py] (open)
  - Partial attempt: Enabled cross-Taeguk Poomsae pools, nearest geup/weight/height scoring, and per-pool lower-geup Taeguk assignment [packages/draw-engine/src/draw.ts]
- [OPEN] #0005 Updated web API URL to follow browser hostname and exposed local API on all interfaces; added WSL origin to dev CORS allowlist [apps/web/lib/api.ts] (open)
- [OPEN] #0003 Browser draw actions fail when crypto.randomUUID is unavailable over WSL HTTP [apps/web/lib/api.ts] (open)
- [DONE] #0025 Kyorugi match numbering jumps by three or four near the end; identify the gap and keep automatic numbers sequential. -> Removed automatic rest-slot numbering gaps in session and compact PDF. Interleaving and rest warnings remain, manual numbers stay pinned. 150 tests and typecheck pass; two Chromium layout failures reproduced with HEAD renderer. Restarted local API and export worker. [packages/shared/src/match-numbering.ts] (fixed)
  - Partial attempt: Sequential fallback removes empty Kyorugi slots and retains rest warnings. Unit regression passed; PDF expectation still encoded skipped slot and two Chromium page-count checks need comparison with baseline.
- [DONE] #0024 Poomsae Semi Prestasi must group only athletes assigned to the same Taegeuk by Geup: 9–8 T1, 7–6 T3, 5–4 T5, 3 T6. -> Strict same-Taegeuk grouping uses the existing movement map in generation and rejects mismatched draft edits without an override. Saved-data simulation verified all 39 pools, 62 focused tests and typecheck passed. Engine bumped to 0.9.4 and local API and worker restarted. [packages/draw-engine/src/draw.ts] (fixed)
  - Partial attempt: Strict Taegeuk grouping and draft move/swap tests passed. Typecheck found the generated POOMSAE_MOVEMENT_MISMATCH reason needs its required params field.
- [DONE] #0023 In Pra Cadet A Under 18 kg, Pool 2 Kota Malang athletes cannot move up to Pool 1, while Pasuruan can. [packages/db/src/command-repository.ts] -> Draft height-limit override now uses the audited reason prompt for moves and swaps. Both saved Malang drops pass after confirmation in rollback-only transactions. Other hard limits remain enforced. 46 tests and full typecheck passed; local API restarted and revision endpoint returned 200. [packages/db/src/command-repository.ts] (fixed)
  - Failed attempt: First override test run used a nonexistent age-specific height tolerance row; the fixture's general UNSET row already resolves to a 50 mm Cadet cap. Updated tests to set the general cap explicitly for both ideal-only and over-limit scenarios.
- [DONE] #0022 Some eligible pools reject drag-and-drop in the draft bracket session. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] -> Draft pool cards accept participant drops across table and bracket surfaces, including visible empty pools. BYEs without rendered matches can start drags. Regression tests cover the bracket heading drop and BYE drag source; 13 session/BracketView tests and web typecheck passed. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] (fixed)
- [DONE] #0021 Senior Putra Under 80 kg still appears as two valid pairs. Height repair only runs on singletons, so it misses same-class pairs that should combine into a full pool. [packages/draw-engine/src/pooling.ts:880] -> Engine 0.9.3 consolidates avoidable pairs after height-first drawing. Redrew and checked all 91 saved Kyorugi Semi-Prestasi categories across three slots (84 Under plus seven Over), with no avoidable singleton or two-athlete pools remaining. Chromium confirmed Senior Putra Under 80 kg shows one pool of four. [packages/draw-engine/src/pooling.ts] (fixed)
- [DONE] #0020 Junior Putra Under 45 kg at 143/153/160/163 cm still splits into two pairs because height fallback favors pairing two stranded athletes over filling a larger same-class pool. [packages/draw-engine/src/pooling.ts:925] -> Prefer the largest available pool when both affected pools cannot fit the height cap. Arena D Junior Putra Under 45 kg now renders as one pool of four. The Cadet Under 51 kg pool remains combined and two in-cap pairs remain separate in regression tests. [packages/draw-engine/src/pooling.ts] (fixed)
- [DONE] #0019 The height-limit walkover fallback excludes over-weight classes, leaving Cadet Putra Over 65 kg split into a singleton and a two-person pool. [packages/draw-engine/src/draw.ts:162] -> Removed the under-only guard. Verified the saved Arena D Cadet Putra Over 65 kg category redraws as one pool of three in Chromium. [packages/draw-engine/src/draw.ts:162] (fixed)
- [DONE] #0018 Cadet female Under 51 kg at 153/155/158/165 cm becomes two pairs: walkover repair chooses splitting a three-person pool over filling it to four when both exceed the height cap. [packages/draw-engine/src/pooling.ts:880] -> Engine 0.9.1 live. New Arena D Day 1 draft shows one Cadet Putri Under 51 kg pool with all four athletes, verified in Chromium. Typecheck and 45 focused engine tests passed. [packages/draw-engine/src/draw.test.ts] (fixed)
- [DONE] #0017 Local API and worker still serve engine 0.6.0 after building the over-class fix. Saved Arena D contains five unsigned over-class rows; recent runs all omit over categories. [scripts/dev.mjs] -> Restarted local API, worker, and web on the rebuilt sources. Regenerated Arena D day one from its stored intake, and verified Chromium renders 31 under categories and all five over classes in the new draft. [scripts/dev.mjs] (fixed)
- [DONE] #0016 Pool reordering uses a direction-dependent target index and leaves gaps between pool cards outside the drop area, so upper and lower placement is unreliable. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] -> Expanded pool cards to accept the upper and lower gaps, selected the insertion side by cursor position, and showed a boundary marker. Verified native Chromium dragging both ways in a saved arena, plus Undo, exports, 130 web tests, and typecheck. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] (fixed)
- ...and 26 older fixed issues not shown (`pjm search`, or `get_issue(issue_id)` via MCP)

## Decisions
- ...3 earlier decisions not shown (`pjm search`, or `search_events(query)` via MCP)
- Arena Kyorugi numbering reserves at least three slots between a played feeder and its next round, prioritizes other playable matches to fill time, preserves manual numbers, and flags infeasible manual overrides. [packages/shared/src/match-numbering.ts]
- Turning arena BYE auto-numbering off opens manual number fields for singleton walkover matches. Saved numbers reserve their slots in web preview and arena PDF in either mode. [packages/shared/src/match-numbering.ts]
- Weight-class reassignment from Cek & Atur Bagan changes only the existing draft revision's Kyorugi pool membership. It requires an audit reason, supports undo/redo, and keeps registration and weigh-in data intact. [packages/db/src/command-repository.ts]
- Session table and bracket mark each participant with their latest applied MOVE_ENTRY or SWAP_ENTRIES from the revision audit. Active BYE markers remain visible alongside later movement badges. [packages/db/src/command-repository.ts]
- Tambah pool appends an empty pool to a pooled category in the existing DRAFT revision via audited ADD_POOL. The session reveals empty pools after creation so the new pool accepts participant drops. [packages/db/src/command-repository.ts:583]
- Reset ke semula restores the whole DRAFT revision by replaying the immutable draw inputs and requiring the original output fingerprint. It clears post-reset movement markers and local arena overrides, preserves original pool IDs and audits the reset. [packages/db/src/draw-run-repository.ts]
- Draft session Undo/Redo restores the exact before/after bracket snapshot from the applied command audit, using a full-state conflict check. Reset and add pool join the undo stack, arena settings are reversible locally, and movement badges follow active audit changes. [packages/db/src/editor-history.ts]
- In the arena preview, unranked pools appear immediately after the last displayed pool in their class, and empty slots share that display order. Match numbering and PDF ordering still exclude empty pools. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx]
- Kyorugi Semi-Prestasi prefers Geup 9–8, 7–6, and 5–4–3. Other pairings within Geup 9–7 or 6–3 receive a smaller soft cost than cross-band or out-of-range mixes. Weight and height scoring still apply. [packages/draw-engine/src/pooling.ts]
- Default Kyorugi Semi-Prestasi height spread targets/caps are 50/70 mm for Senior and Junior, 40/50 mm for Cadet, and 40/40 mm for all Pra Cadet divisions. The draw engine applies defaults to stored policies whose effective height maximum is UNSET. [packages/draw-engine/src/pooling.ts]
- Redraw uses the latest stored intake and active rules for the selected arena/day, creates a separate draft, and forwards the new run to the waiting page. Schedule runs store slot identity in draw_run.params so Lihat Bagan opens the latest usable draw and legacy deterministic seeds remain readable. [apps/api/src/tournament/schedule.controller.ts]
- Kyorugi Semi-Prestasi preserves the same-class height-first draft and repairs walkovers in both Under and Over classes. Then it consolidates avoidable two-athlete pools, including adjacent triples or a larger pool when needed, before applying soft height, weight, and belt scores. Explicit maxima and other hard rules still apply. [packages/draw-engine/src/pooling.ts]
- Authorized draft participant moves and swaps may exceed a pool's maximum height spread after confirmation with an audit reason. Other hard constraints remain enforced and the draw generator still uses the original height limit.
- Poomsae Semi Prestasi uses strict same-Taegeuk pools based on the configured Geup movement map. Data bypass and manual confirmation cannot mix movements. The existing category keys stay stable, and existing draws must be regenerated to regroup old pools. [packages/draw-engine/src/draw.ts]
- Automatic Kyorugi arena numbering uses consecutive numbers. It interleaves matches for rest where possible and warns when rest is short. Explicit manual numbers remain authoritative. The compact PDF template version is bumped to avoid serving an old numbered export. [packages/shared/src/match-numbering.ts]

## Notes
- feat(bracket): diagonal funnel connector instead of a right-angle elbow
- feat(session): filter the web bagan view to one arena/day slot, matching the PDF export
- style: trim redundant sesi intro text, enlarge slot label, widen PDF name/contingent columns
- feat(bracket): collapse a bye pairing to a single row, add a Simpan confirmation button
- Verified height fallback in draw.test.ts against a full pool and a different under class; Arena D saved-data simulation reduced walkovers from 28 to 10, with 12 height exceptions. Local API and worker restarted on engine 0.9.0. [packages/draw-engine/src/draw.test.ts]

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
- `fixtures/rulesets/class_under.json`

## Open questions
- None logged yet.
