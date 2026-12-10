# #0014 Arena generation can return a SAFE draw from an older engine version when the same seed is reused, bypassing new height caps.

- 2026-12-10T11:12:11Z `issue`: Arena generation can return a SAFE draw from an older engine version when the same seed is reused, bypassing new height caps. [apps/api/src/tournament/schedule.controller.ts:153]
- 2026-12-10T11:12:33Z `fix`: Scope reusable arena runs to the installed engine version for SAFE, QUEUED, and RUNNING statuses. Verified in PGlite that a newer-requested old SAFE row is ignored and an old-only result triggers generation. [apps/api/src/tournament/schedule.controller.ts:153]
