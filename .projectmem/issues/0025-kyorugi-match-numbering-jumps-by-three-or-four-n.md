# #0025 Kyorugi match numbering jumps by three or four near the end; identify the gap and keep automatic numbers sequential.

- 2026-12-11T05:49:14Z `issue`: Kyorugi match numbering jumps by three or four near the end; identify the gap and keep automatic numbers sequential.
- 2026-12-11T05:50:27Z `attempt`: Sequential fallback removes empty Kyorugi slots and retains rest warnings. Unit regression passed; PDF expectation still encoded skipped slot and two Chromium page-count checks need comparison with baseline. (partial)
- 2026-12-11T05:51:56Z `fix`: Removed automatic rest-slot numbering gaps in session and compact PDF. Interleaving and rest warnings remain, manual numbers stay pinned. 150 tests and typecheck pass; two Chromium layout failures reproduced with HEAD renderer. Restarted local API and export worker. [packages/shared/src/match-numbering.ts]
