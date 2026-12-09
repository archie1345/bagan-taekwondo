# BaganTKD - one-command local launcher.
#
# Starts PostgreSQL (Docker), builds the API/worker, applies database migrations, then opens the
# API, the worker, and the web app each in their own clearly-titled window. Run this once, wait a
# few seconds, then open the web app URL it prints.
#
# Usage (from the repo root, in PowerShell):
#   powershell -ExecutionPolicy Bypass -File scripts/start-all.ps1
#
# Requirements: Docker Desktop running, Node.js installed. Nothing else to configure by hand.

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

# A DEDICATED database, separate from the one `pnpm test:db` uses ("bagantkd") -- running the test
# suite against the same database as interactive use left it full of throwaway test tournaments.
$DbUrl = 'postgres://bagantkd:bagantkd_dev_only@127.0.0.1:5433/bagantkd_dev'
$WebPort = 3001

& node scripts/dev.mjs --setup-only
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$EnvPath = Join-Path $RepoRoot '.env'
$NikEncKey = (Get-Content $EnvPath | Where-Object { $_ -match '^NIK_ENCRYPTION_KEY=' }) -replace '^NIK_ENCRYPTION_KEY=', ''
$NikIdxKey = (Get-Content $EnvPath | Where-Object { $_ -match '^NIK_BLIND_INDEX_KEY=' }) -replace '^NIK_BLIND_INDEX_KEY=', ''
# Both hostnames are allowed since the browser's Origin header depends on which one is typed into
# the address bar (localhost vs 127.0.0.1) -- without this, the web app's fetch calls fail silently
# with "Failed to fetch" (a CORS block, invisible to curl-based testing).
$CorsOrigin = "http://localhost:$WebPort,http://127.0.0.1:$WebPort"

Write-Host 'Opening API, worker, and web in their own windows...' -ForegroundColor Cyan

Start-Process powershell -ArgumentList @(
  '-NoExit', '-Command',
  "`$Host.UI.RawUI.WindowTitle = 'BaganTKD - API (http://127.0.0.1:3000)'; Set-Location '$RepoRoot'; `$env:DATABASE_URL = '$DbUrl'; `$env:NIK_ENCRYPTION_KEY = '$NikEncKey'; `$env:NIK_BLIND_INDEX_KEY = '$NikIdxKey'; `$env:CORS_ORIGIN = '$CorsOrigin'; node apps/api/dist/main.js"
) | Out-Null

Start-Process powershell -ArgumentList @(
  '-NoExit', '-Command',
  "`$Host.UI.RawUI.WindowTitle = 'BaganTKD - Worker (draws/PDF/XLSX)'; Set-Location '$RepoRoot'; `$env:DATABASE_URL = '$DbUrl'; `$env:NIK_ENCRYPTION_KEY = '$NikEncKey'; `$env:NIK_BLIND_INDEX_KEY = '$NikIdxKey'; node apps/worker/dist/main.js"
) | Out-Null

Start-Process powershell -ArgumentList @(
  '-NoExit', '-Command',
  "`$Host.UI.RawUI.WindowTitle = 'BaganTKD - Web (http://localhost:$WebPort)'; Set-Location '$RepoRoot\apps\web'; npx -y next dev -p $WebPort"
) | Out-Null

Write-Host ''
Write-Host 'Three windows just opened: API, Worker, Web.' -ForegroundColor Green
Write-Host "Wait about 10-15 seconds for them to finish starting, then open:" -ForegroundColor Green
Write-Host "  http://localhost:$WebPort" -ForegroundColor Green
Write-Host ''
Write-Host 'To stop everything: close those 3 windows, then (optional) run scripts/stop-all.ps1' -ForegroundColor Yellow
Write-Host 'to also stop the database container.'
Write-Host ''
