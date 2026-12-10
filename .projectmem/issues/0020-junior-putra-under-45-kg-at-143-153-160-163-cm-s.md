# #0020 Junior Putra Under 45 kg at 143/153/160/163 cm still splits into two pairs because height fallback favors pairing two stranded athletes over filling a larger same-class pool.

- 2026-12-10T15:06:03Z `issue`: Junior Putra Under 45 kg at 143/153/160/163 cm still splits into two pairs because height fallback favors pairing two stranded athletes over filling a larger same-class pool. [packages/draw-engine/src/pooling.ts:925]
- 2026-12-10T15:09:07Z `fix`: Prefer the largest available pool when both affected pools cannot fit the height cap. Arena D Junior Putra Under 45 kg now renders as one pool of four. The Cadet Under 51 kg pool remains combined and two in-cap pairs remain separate in regression tests. [packages/draw-engine/src/pooling.ts]
