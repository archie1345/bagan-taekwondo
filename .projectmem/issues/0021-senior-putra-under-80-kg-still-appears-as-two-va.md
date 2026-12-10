# #0021 Senior Putra Under 80 kg still appears as two valid pairs. Height repair only runs on singletons, so it misses same-class pairs that should combine into a full pool.

- 2026-12-10T15:10:18Z `issue`: Senior Putra Under 80 kg still appears as two valid pairs. Height repair only runs on singletons, so it misses same-class pairs that should combine into a full pool. [packages/draw-engine/src/pooling.ts:880]
- 2026-12-10T15:16:56Z `fix`: Engine 0.9.3 consolidates avoidable pairs after height-first drawing. Redrew and checked all 91 saved Kyorugi Semi-Prestasi categories across three slots (84 Under plus seven Over), with no avoidable singleton or two-athlete pools remaining. Chromium confirmed Senior Putra Under 80 kg shows one pool of four. [packages/draw-engine/src/pooling.ts]
