#!/bin/sh
# SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Revoke every API key of a team account (see create-apikey.sh).
#   ./deploy/prod/delete-apikey.sh <email>
#   POLIS_ENV=local ./deploy/prod/delete-apikey.sh <email>
set -eu

env="${POLIS_ENV:-prod}"
db="citizens-polis-${env}_postgres_1"
dbname=polis

email="${1:-}"
if [ -z "$email" ]; then printf 'Email of the account: '; read -r email; fi
dummy="$(printf '%s' "$email" | tr -d '[:space:]' | tr 'A-Z' 'a-z' | md5sum | cut -d' ' -f1)@dummy.net"

deleted=$(docker exec -i "$db" psql -U postgres -d "$dbname" -At -v ON_ERROR_STOP=1 \
  -v email="$dummy" <<'SQL'
DELETE FROM apikeysndvweifu
WHERE uid = (SELECT uid FROM users WHERE LOWER(email) = LOWER(:'email'))
RETURNING apikey;
SQL
)

count=$(printf '%s' "$deleted" | grep -c . || true)
echo "Revoked $count key(s) for $email."
