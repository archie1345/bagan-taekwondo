# #0002 Local web app refuses localhost connections

- 2026-12-09T11:52:36Z `issue`: Local web app refuses localhost connections [apps/web]
- 2026-12-09T11:53:08Z `attempt`: Checked local listeners and HTTP responses; Next.js web app responds 200 on port 3001, API listens on 3000, PostgreSQL is healthy. [scripts/dev.mjs] (partial)
- 2026-12-09T11:54:37Z `attempt`: Confirmed Next.js listens on all interfaces and returns HTTP 200 on loopback and workspace IP; browser-side localhost still needs workspace port forwarding. [scripts/dev.mjs] (partial)
- 2026-12-09T12:28:51Z `fix`: Local browser API fetch now follows web hostname; API binds WSL interfaces and allows WSL web origin. Verified HTTP response and CORS preflight. [apps/api/src/main.ts]
