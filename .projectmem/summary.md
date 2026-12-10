# projectmem - bagan-taekwondo

_Last updated: 2026-12-10_

## Project purpose
Deterministic, auditable, explainable draw system for Taekwondo tournaments (prestasi and semi-prestasi, Kyorugi and Poomsae): intake, validation, pooling, brackets, byes, seeds, contingent separation, explainability, a review/editing web UI, and PDF/XLSX export.

## Recent issues
- [OPEN] #0010 Undo BYE masih gagal; pool kosong tersembunyi, gabungan BYE tidak dikenali dari provenance, dan move lintas kategori ditolak. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] (open)
  - Partial attempt: Found merge marker write condition inverted; persist marker correctly, split by provenance, show empty pools toggle, and support pool sizes beyond two. pnpm typecheck passes; behavior not test-run. [packages/db/src/command-repository.ts]
- [OPEN] #0006 Poomsae semi-prestasi bracket pools split by Taeguk and ignore weight; proposal requires nearest age, belt, weight, height grouping [fixtures/rulesets/generate_2026_provisional.py] (open)
  - Partial attempt: Enabled cross-Taeguk Poomsae pools, nearest geup/weight/height scoring, and per-pool lower-geup Taeguk assignment [packages/draw-engine/src/draw.ts]
- [OPEN] #0005 Updated web API URL to follow browser hostname and exposed local API on all interfaces; added WSL origin to dev CORS allowlist [apps/web/lib/api.ts] (open)
- [OPEN] #0003 Browser draw actions fail when crypto.randomUUID is unavailable over WSL HTTP [apps/web/lib/api.ts] (open)
- [DONE] #0017 Local API and worker still serve engine 0.6.0 after building the over-class fix. Saved Arena D contains five unsigned over-class rows; recent runs all omit over categories. [scripts/dev.mjs] -> Restarted local API, worker, and web on the rebuilt sources. Regenerated Arena D day one from its stored intake, and verified Chromium renders 31 under categories and all five over classes in the new draft. [scripts/dev.mjs] (fixed)
- [DONE] #0016 Pool reordering uses a direction-dependent target index and leaves gaps between pool cards outside the drop area, so upper and lower placement is unreliable. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] -> Expanded pool cards to accept the upper and lower gaps, selected the insertion side by cursor position, and showed a boundary marker. Verified native Chromium dragging both ways in a saved arena, plus Undo, exports, 130 web tests, and typecheck. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] (fixed)
- [DONE] #0015 Kyorugi over-weight (+) classes are missing from the system; trace ruleset, import, schedule, and display handling. [fixtures/rulesets/class_under.json] -> Resolve unsigned Kyorugi schedule thresholds to the scoped, configured over code while preserving explicit under classes. Verified generation, session and export with both signs in one arena, 28 DB tests and two unit cases; latest stored data matches seven over codes. [packages/intake/src/sps-workbook.ts] (fixed)
  - Partial attempt: Matched legacy unsigned schedule weights against configured over classes, then reused the match in generation, session views, export, and corrections. All 28 DB tests passed; typecheck exposed a nullable closure capture. [packages/intake/src/sps-workbook.ts]
- [DONE] #0014 Arena generation can return a SAFE draw from an older engine version when the same seed is reused, bypassing new height caps. [apps/api/src/tournament/schedule.controller.ts:153] -> Scope reusable arena runs to the installed engine version for SAFE, QUEUED, and RUNNING statuses. Verified in PGlite that a newer-requested old SAFE row is ignored and an old-only result triggers generation. [apps/api/src/tournament/schedule.controller.ts:153] (fixed)
- [DONE] #0013 Kyorugi Semi-Prestasi pooling lacks preferred Geup pairings and bands, and generated pools can have wide belt and height spreads. [packages/draw-engine/src/pooling.ts] -> Added soft Geup group costs for Kyorugi Semi-Prestasi and verified preferred pools plus a mixed 9/7/3 fallback. The full engine run had 112 passes, and the only failure reproduces with HEAD pooling code (UNSET maxima expected 4, got 6). [packages/draw-engine/src/pool-size-preference.test.ts:58] (fixed)
  - Partial attempt: Added soft preferred Geup scoring in poolCost. Typecheck passed, and the draw-engine suite reported two failures requiring triage. [packages/draw-engine/src/pooling.ts]
  - Partial attempt: Added age-based height caps with stored-policy fallback and engine-version-aware arena reuse. Boundary cases passed; four existing tests assume uncapped heights or ignore pool shape before cost. [packages/draw-engine/src/pooling.ts]
- [DONE] #0012 Implement explicit cross-category weight class reassignment from draw editor. [packages/db/src/command-repository.ts] -> Added audited draft Kyorugi class reassignment via table/bracket drag with undo, same-revision existing target pools, compatibility and capacity checks. 16 focused database/web tests and typecheck passed. Local API restarted. [packages/db/src/command-repository.ts:414] (fixed)
- [DONE] #0011 Legacy BYE merges lack transfer markers and cannot split; recover provenance from applied move history. [packages/db/src/command-repository.ts] -> Recover BYE provenance and origin pool from applied command audit, use it for split and preview badges, and route empty-pool drops through split. 11 DB and 3 web tests passed; restarted local API and confirmed an existing transfer reads back. [packages/db/src/command-repository.ts] (fixed)
- [DONE] #0009 Undo gagal membatalkan penggabungan BYE; preview belum menandai data BYE bermasalah atau BYE pindahan. [packages/db/src/command-repository.ts] -> BYE split undo now accepts its emptied original pool; transferred BYEs retain visible badges and inconsistent pool state gets highlighted. pnpm typecheck passes. [packages/db/src/command-repository.ts] (fixed)
  - Failed attempt: First typecheck found TS4111 dot access on params.entryId; changed to index access. [packages/db/src/command-repository.ts]
- [DONE] #0008 Older Poomsae categories lose their movement label in arena PDF and preview. Kyorugi arena auto numbering schedules feeder and next-round matches without rest slots. [packages/shared/src/match-numbering.ts] -> Kyorugi arena numbering reserves three rest slots between feeder and next match, and Poomsae movement renders inline in participant rows with a legacy category fallback. Chromium verified 37 Kyorugi transitions and 11 Taeguk rows; compact PDF, web and export worker tests pass. [packages/shared/src/match-numbering.ts] (fixed)
- [DONE] #0007 Arena regression: Kyorugi fails to load, both disciplines fail export, and BYE numbers are missing from preview; toggle must apply across arena [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] -> Verified both real dev arenas in Chromium, global BYE toggle, and scope-bound PDFs for Kyorugi and Poomsae via PostgreSQL worker tests. Applied migration 0011 and restarted local services. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] (fixed)
  - Partial attempt: Bound arena navigation to the requested run, unified schedule matching, and connected one arena BYE toggle to preview and persisted PDF options. Testing found Poomsae schedule aliases needed fallback normalization.
- ...and 18 older fixed issues not shown (`pjm search`, or `get_issue(issue_id)` via MCP)

## Decisions
- Both local launchers use scripts/dev.mjs for setup. The Windows wrapper retains its three service windows; --setup-only runs provisioning independently.
- Poomsae semi-prestasi categories group by age/gender/format across Taeguk bands; pools optimize active belt, weight, and height spread and use the lower-geup mapped Taeguk [fixtures/rulesets/class_under.json]
- The arena/day BYE button defaults on and numbers singleton pools across both disciplines. Arena preview and compact PDF resolve the same sequence and skip internal BYE pairings. [packages/shared/src/match-numbering.ts]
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
- Kyorugi Semi-Prestasi under classes may exceed the default height cap to prevent a walkover. Apply fallback after strict pooling, prefer the smallest height overage, and preserve explicit rule-set maxima and other hard rules. [packages/draw-engine/src/draw.ts]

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
