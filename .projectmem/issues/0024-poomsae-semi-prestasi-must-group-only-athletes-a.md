# #0024 Poomsae Semi Prestasi must group only athletes assigned to the same Taegeuk by Geup: 9–8 T1, 7–6 T3, 5–4 T5, 3 T6.

- 2026-12-11T04:17:57Z `issue`: Poomsae Semi Prestasi must group only athletes assigned to the same Taegeuk by Geup: 9–8 T1, 7–6 T3, 5–4 T5, 3 T6.
- 2026-12-11T04:20:51Z `attempt`: Strict Taegeuk grouping and draft move/swap tests passed. Typecheck found the generated POOMSAE_MOVEMENT_MISMATCH reason needs its required params field. (partial)
- 2026-12-11T04:21:43Z `attempt`: Draw and draft command regressions pass for all four Taegeuk groups, data bypass, same-group swap, and cross-group edits with an override reason. Broader suite found existing UNSET maxima and spreadsheet tab selection failures. (worked)
- 2026-12-11T04:23:15Z `fix`: Strict same-Taegeuk grouping uses the existing movement map in generation and rejects mismatched draft edits without an override. Saved-data simulation verified all 39 pools, 62 focused tests and typecheck passed. Engine bumped to 0.9.4 and local API and worker restarted. [packages/draw-engine/src/draw.ts]
