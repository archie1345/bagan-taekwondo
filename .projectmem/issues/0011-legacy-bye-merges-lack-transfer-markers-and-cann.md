# #0011 Legacy BYE merges lack transfer markers and cannot split; recover provenance from applied move history.

- 2026-12-10T03:38:14Z `issue`: Legacy BYE merges lack transfer markers and cannot split; recover provenance from applied move history. [packages/db/src/command-repository.ts]
- 2026-12-10T03:41:58Z `fix`: Recover BYE provenance and origin pool from applied command audit, use it for split and preview badges, and route empty-pool drops through split. 11 DB and 3 web tests passed; restarted local API and confirmed an existing transfer reads back. [packages/db/src/command-repository.ts]
