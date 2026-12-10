# #0018 Cadet female Under 51 kg at 153/155/158/165 cm becomes two pairs: walkover repair chooses splitting a three-person pool over filling it to four when both exceed the height cap.

- 2026-12-10T15:00:16Z `issue`: Cadet female Under 51 kg at 153/155/158/165 cm becomes two pairs: walkover repair chooses splitting a three-person pool over filling it to four when both exceed the height cap. [packages/draw-engine/src/pooling.ts:880]
- 2026-12-10T15:02:48Z `attempt`: Prioritized in-cap placement first, then filling available space before splitting, in repairHeightWalkovers. The screenshot heights now draw one pool of four; two cap-compliant pairs stay separate. [packages/draw-engine/src/pooling.ts] (worked)
- 2026-12-10T15:02:52Z `fix`: Engine 0.9.1 live. New Arena D Day 1 draft shows one Cadet Putri Under 51 kg pool with all four athletes, verified in Chromium. Typecheck and 45 focused engine tests passed. [packages/draw-engine/src/draw.test.ts]
