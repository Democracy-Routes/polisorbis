#!/bin/sh
# SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Issue an API key for an existing team account, for a Citizens installation
# that will call POST /api/v3/citizens/import with
# `Authorization: Bearer <key>`. Conversations it creates belong to that
# account. The key is printed once; store it in Citizens' environment, never
# in git or chat. Rotate with delete-apikey.sh then this script again.
#
#   ./deploy/prod/create-apikey.sh <email>
#   POLIS_ENV=local ./deploy/prod/create-apikey.sh <email>   # local stack
#
# The account is found by md5(email, trimmed and lowercased)@dummy.net, the form PolisOrbis
# stores (see create-account.sh); if several user rows share the email, the
# lowest uid that has a password is used. The key has the shape PolisOrbis's own
# (commented-out) generator used: "pkey_" + 17 token characters, which fits
# the VARCHAR(32) column.
set -eu

env="${POLIS_ENV:-prod}"
server="citizens-polis-${env}_server_1"
db="citizens-polis-${env}_postgres_1"
dbname=polis

email="${1:-}"
if [ -z "$email" ]; then printf 'Email of the account: '; read -r email; fi
dummy="$(printf '%s' "$email" | tr -d '[:space:]' | tr 'A-Z' 'a-z' | md5sum | cut -d' ' -f1)@dummy.net"

key=$(docker exec -i "$server" node -e '
const crypto = require("crypto");
// Same alphabet rules as server/src/auth/password.ts generateToken: base64
// with look-alike characters replaced, lower-case, first character a digit.
let s = crypto.randomBytes(24).toString("base64").replace(/[+/=]/g, "")
  .replace(/[lIO0]/g, "x").toLowerCase();
process.stdout.write("pkey_" + s.slice(0, 17));')

inserted=$(docker exec -i "$db" psql -U postgres -d "$dbname" -At -v ON_ERROR_STOP=1 \
  -v email="$dummy" -v key="$key" <<'SQL'
INSERT INTO apikeysndvweifu (uid, apikey)
SELECT u.uid, :'key' FROM users u
JOIN jianiuevyew p ON p.uid = u.uid
WHERE LOWER(u.email) = LOWER(:'email')
ORDER BY u.uid LIMIT 1
RETURNING uid;
SQL
)

if [ -n "$inserted" ]; then
  echo "API key for $email (shown once, store it in Citizens' environment):"
  echo "$key"
else
  echo "No account with that email." >&2
  exit 1
fi
