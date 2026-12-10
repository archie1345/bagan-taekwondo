# #0008 Older Poomsae categories lose their movement label in arena PDF and preview. Kyorugi arena auto numbering schedules feeder and next-round matches without rest slots.

- 2026-12-09T17:19:34Z `issue`: Older Poomsae categories lose their movement label in arena PDF and preview. Kyorugi arena auto numbering schedules feeder and next-round matches without rest slots. [packages/shared/src/match-numbering.ts]
- 2026-12-09T18:12:05Z `fix`: Kyorugi arena numbering reserves three rest slots between feeder and next match, and Poomsae movement renders inline in participant rows with a legacy category fallback. Chromium verified 37 Kyorugi transitions and 11 Taeguk rows; compact PDF, web and export worker tests pass. [packages/shared/src/match-numbering.ts]
