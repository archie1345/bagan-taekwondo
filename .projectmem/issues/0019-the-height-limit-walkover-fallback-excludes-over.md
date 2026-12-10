# #0019 The height-limit walkover fallback excludes over-weight classes, leaving Cadet Putra Over 65 kg split into a singleton and a two-person pool.

- 2026-12-10T15:05:06Z `issue`: The height-limit walkover fallback excludes over-weight classes, leaving Cadet Putra Over 65 kg split into a singleton and a two-person pool. [packages/draw-engine/src/draw.ts:162]
- 2026-12-10T15:09:01Z `fix`: Removed the under-only guard. Verified the saved Arena D Cadet Putra Over 65 kg category redraws as one pool of three in Chromium. [packages/draw-engine/src/draw.ts:162]
