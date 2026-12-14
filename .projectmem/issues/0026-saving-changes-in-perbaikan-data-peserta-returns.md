# #0026 Saving changes in Perbaikan Data Peserta returns Internal Server Error.

- 2026-12-12T00:08:54Z `issue`: Saving changes in Perbaikan Data Peserta returns Internal Server Error.
- 2026-12-12T00:12:03Z `attempt`: Moved previous draw ordering into PostgreSQL. Regression reproduced HTTP 500 before the fix and passed after it; 25 focused tests and typecheck passed. [apps/api/src/tournament/entry-inspection.controller.ts:467] (worked)
- 2026-12-12T00:12:07Z `fix`: Sort latest candidate runs per seed by requested_at in PostgreSQL, avoiding Date.localeCompare. PATCH regression passes, and rollback-only local smoke test produced 19 remix runs. [apps/api/src/tournament/entry-inspection.controller.ts:467]
