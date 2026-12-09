# #0004 Browser draw actions fail when crypto.randomUUID is unavailable over WSL HTTP

- 2026-12-09T12:22:02Z `issue`: Browser draw actions fail when crypto.randomUUID is unavailable over WSL HTTP [apps/web/lib/api.ts]
- 2026-12-09T12:23:13Z `attempt`: Added shared idempotency key fallback for browsers without crypto.randomUUID; web typecheck passes [apps/web/lib/api.ts] (worked)
- 2026-12-09T12:23:15Z `fix`: Shared idempotency key helper falls back when crypto.randomUUID is unavailable [apps/web/lib/api.ts]
