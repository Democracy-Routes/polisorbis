#!/bin/sh
# SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Run Citizen-polis-orbis on this host (from the repository root): ./deploy/polis.sh local|prod up|down|ps|logs [service]
#   local  development, 127.0.0.1:8190, http://localhost:8190
#   prod   polis.democracyroutes.com, 127.0.0.1:8192 behind the host nginx
# Both listen on 127.0.0.1 only. Run one at a time: the host is short of RAM.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)
target=${1:-}
case "$target" in
  local|prod) shift ;;
  *) echo "usage: $0 local|prod up|down|ps|logs [service]" >&2; exit 2 ;;
esac
dir="$here/$target"
env_file="$dir/.env"

# First run: write a git-ignored .env with fresh secrets and every outbound
# service switched off.
if [ ! -f "$env_file" ]; then
  pg_pass=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')
  ws_pass=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')
  if [ "$target" = prod ]; then
    host=polis.democracyroutes.com
    mode="DEV_MODE=false
API_PROD_HOSTNAME=$host
DOMAIN_OVERRIDE=$host
EMBED_SERVICE_HOSTNAME=$host"
  else
    mode="DEV_MODE=true
API_DEV_HOSTNAME=localhost:8190
EMBED_SERVICE_HOSTNAME=localhost:8190"
  fi
  umask 077
  cat > "$env_file" <<EOF
COMPOSE_PROJECT_NAME=citizens-polis-$target
TAG=dev
SERVER_ENV_FILE=$env_file
API_SERVER_PORT=5000
STATIC_FILES_PORT=8080
STATIC_FILES_ADMIN_PORT=8080
STATIC_FILES_PARTICIPATION_PORT=8080
STATIC_FILES_HOST=file-server
$mode
MATH_ENV=prod
ADMIN_UIDS=[]
ADMIN_EMAILS=[]
POLIS_FROM_ADDRESS=Democracy Routes Polis <noreply@democracyroutes.com>
POSTGRES_DB=polis
POSTGRES_USER=postgres
POSTGRES_PASSWORD=$pg_pass
POSTGRES_PORT=5432
POSTGRES_HOST=postgres:5432
DATABASE_URL=postgres://postgres:$pg_pass@postgres:5432/polis
WEBSERVER_USERNAME=ws-user
WEBSERVER_PASS=$ws_pass
EMAIL_TRANSPORT_TYPES=
SHOULD_USE_TRANSLATION_API=false
ENABLE_TWITTER_WIDGETS=false
FB_APP_ID=
GA_TRACKING_ID=
AKISMET_ANTISPAM_API_KEY=
MAXMIND_LICENSEKEY=
MAXMIND_USERID=
P_OPENID_ENABLED=false
# PolisOrbis sandbox purge (deletes conversations older than 48 h): off.
PRUNE_ENABLED=false
# AI statement drafting: off until base URL and model are set. Any
# OpenAI-compatible chat API; see docs/production.md "AI drafting".
AI_PROVIDER_BASE_URL=
AI_PROVIDER_API_KEY=
AI_MODEL=
AI_PROVIDER_NAME=
AI_JSON_MODE=
EOF
  echo "Wrote $env_file"
fi

dc() {
  docker-compose --env-file "$env_file" \
    -f "$root/docker-compose.yml" \
    -f "$dir/compose.override.yml" "$@"
}

# nginx-proxy from the upstream file is never started: the host nginx (prod)
# or nothing (local) sits in front of the server.
services="postgres file-server server math"

case "${1:-}" in
  up)
    dc pull -q --ignore-pull-failures $services 2>/dev/null || true
    dc up -d --no-build $services
    ;;
  down) dc down ;;
  ps) dc ps ;;
  logs) shift; dc logs --tail 100 "$@" ;;
  *) echo "usage: $0 $target up|down|ps|logs [service]" >&2; exit 2 ;;
esac
