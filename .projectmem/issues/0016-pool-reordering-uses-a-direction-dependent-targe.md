# #0016 Pool reordering uses a direction-dependent target index and leaves gaps between pool cards outside the drop area, so upper and lower placement is unreliable.

- 2026-12-10T14:27:46Z `issue`: Pool reordering uses a direction-dependent target index and leaves gaps between pool cards outside the drop area, so upper and lower placement is unreliable. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx]
- 2026-12-10T14:30:49Z `fix`: Expanded pool cards to accept the upper and lower gaps, selected the insertion side by cursor position, and showed a boundary marker. Verified native Chromium dragging both ways in a saved arena, plus Undo, exports, 130 web tests, and typecheck. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx]
