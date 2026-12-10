# #0007 Arena regression: Kyorugi fails to load, both disciplines fail export, and BYE numbers are missing from preview; toggle must apply across arena

- 2026-12-09T16:46:01Z `issue`: Arena regression: Kyorugi fails to load, both disciplines fail export, and BYE numbers are missing from preview; toggle must apply across arena [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx]
- 2026-12-09T16:59:39Z `attempt`: Bound arena navigation to the requested run, unified schedule matching, and connected one arena BYE toggle to preview and persisted PDF options. Testing found Poomsae schedule aliases needed fallback normalization. (partial)
- 2026-12-09T17:04:12Z `fix`: Verified both real dev arenas in Chromium, global BYE toggle, and scope-bound PDFs for Kyorugi and Poomsae via PostgreSQL worker tests. Applied migration 0011 and restarted local services. [apps/web/app/tournaments/[id]/sesi/[revisionId]/page.tsx]
