#!/bin/sh
# Run with sh scripts/test-dev-setup.sh. All setup commands run against a temporary workspace.
set -eu
repo=$(cd "$(dirname "$0")/.." && pwd)
node=$(command -v node)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/scripts" "$work/bin" "$work/node_modules"
cp "$repo/scripts/dev.mjs" "$work/scripts/"
cd "$work"
printf '%s\n' '{"packageManager":"pnpm@1.2.3"}' > package.json

if PATH="$work/bin" "$node" scripts/dev.mjs --setup-only > log 2>&1; then exit 1; fi
grep -q '"start PostgreSQL" failed (spawnSync docker ENOENT)' log
cp .env original.env

cat > bin/docker <<'SH'
#!/bin/sh
case "$1 $2" in
  'compose ps') echo container ;;
  'inspect '*) echo healthy ;;
  'compose up'|'compose exec') ;;
  *) exit 2 ;;
esac
SH
cat > bin/npx <<'SH'
#!/bin/sh
echo "$*" >> commands
case "$*" in *" build") exit "${BUILD_STATUS:-0}" ;; esac
SH
chmod +x bin/docker bin/npx
PATH="$work/bin" "$node" scripts/dev.mjs --setup-only
cmp original.env .env
diff - commands <<'EXPECTED'
-y pnpm@1.2.3 install --frozen-lockfile
-y pnpm@1.2.3 --filter @bagantkd/export exec playwright install chromium
-y pnpm@1.2.3 build
-y pnpm@1.2.3 --filter @bagantkd/db migrate
EXPECTED

status=0
PATH="$work/bin" BUILD_STATUS=7 "$node" scripts/dev.mjs --setup-only > log 2>&1 || status=$?
test "$status" -eq 7
grep -q '"build API and worker" failed (exit 7)' log
test "$(tail -1 commands)" = '-y pnpm@1.2.3 build'
