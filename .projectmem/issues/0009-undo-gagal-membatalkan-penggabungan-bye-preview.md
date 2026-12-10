# #0009 Undo gagal membatalkan penggabungan BYE; preview belum menandai data BYE bermasalah atau BYE pindahan.

- 2026-12-10T03:16:31Z `issue`: Undo gagal membatalkan penggabungan BYE; preview belum menandai data BYE bermasalah atau BYE pindahan. [packages/db/src/command-repository.ts]
- 2026-12-10T03:20:43Z `attempt`: First typecheck found TS4111 dot access on params.entryId; changed to index access. [packages/db/src/command-repository.ts] (failed)
- 2026-12-10T03:21:06Z `attempt`: Removed stale is_walkover prerequisite for empty split target; persisted transferred BYE IDs and added session preview markers and inconsistency highlight. pnpm typecheck passes. [packages/db/src/command-repository.ts] (worked)
- 2026-12-10T03:21:13Z `fix`: BYE split undo now accepts its emptied original pool; transferred BYEs retain visible badges and inconsistent pool state gets highlighted. pnpm typecheck passes. [packages/db/src/command-repository.ts]
- 2026-12-10T03:22:03Z `attempt`: Split eligibility now requires transferred-entry marker, supports destination pools with extra entries, and accepts emptied former BYE pool. pnpm typecheck passes. [packages/db/src/command-repository.ts] (worked)
