# #0022 Some eligible pools reject drag-and-drop in the draft bracket session.

- 2026-12-11T02:19:54Z `issue`: Some eligible pools reject drag-and-drop in the draft bracket session. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx]
- 2026-12-11T02:22:52Z `attempt`: Moved participant drops to the pool card and kept bracket row handling. Regression reproduced a rejected dragover before the change; eight session tests and web typecheck passed. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx] (worked)
- 2026-12-11T02:24:49Z `fix`: Draft pool cards accept participant drops across table and bracket surfaces, including visible empty pools. BYEs without rendered matches can start drags. Regression tests cover the bracket heading drop and BYE drag source; 13 session/BracketView tests and web typecheck passed. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx]
