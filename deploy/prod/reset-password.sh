#!/bin/sh
# SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Set a new password for an account on polis.democracyroutes.com. The admin
# page's reset form needs outgoing email, which is off. Run it on the host,
# in a terminal: ./deploy/prod/reset-password.sh
# The password is hashed with Polis's own bcryptjs (cost 12, as in
# server/src/auth/password.ts) and never appears in a command line. The
# account is found by md5(email, trimmed and lowercased)@dummy.net, the form PolisOrbis
# stores (see create-account.sh).
set -eu

server=citizens-polis-prod_server_1
db=citizens-polis-prod_postgres_1

printf 'Email: '; read -r email
stty -echo; printf 'New password (8+ characters): '; read -r password; echo
printf 'Again: '; read -r again; stty echo; echo
if [ "$password" != "$again" ]; then echo "The passwords differ." >&2; exit 1; fi
if [ "${#password}" -lt 8 ]; then echo "At least 8 characters." >&2; exit 1; fi

dummy="$(printf '%s' "$email" | tr -d '[:space:]' | tr 'A-Z' 'a-z' | md5sum | cut -d' ' -f1)@dummy.net"

hash=$(printf '%s' "$password" | docker exec -i "$server" node -e '
let p = ""; process.stdin.on("data", (d) => (p += d)).on("end", () =>
  process.stdout.write(require("bcryptjs").hashSync(p, 12)));')

updated=$(docker exec -i "$db" psql -U postgres -d polis -At -v ON_ERROR_STOP=1 \
  -v email="$dummy" -v hash="$hash" <<'SQL'
UPDATE jianiuevyew SET pwhash = :'hash'
WHERE uid = (SELECT uid FROM users WHERE LOWER(email) = LOWER(:'email'))
RETURNING uid;
SQL
)

if [ -n "$updated" ]; then
  echo "Password changed. Sign in at https://polis.democracyroutes.com/signin"
else
  echo "No account with that email." >&2
  exit 1
fi
