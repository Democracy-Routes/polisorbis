#!/bin/sh
# SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Create a team account on polis.democracyroutes.com. Public sign-up is
# blocked in nginx, so this talks to the server on 127.0.0.1:8192 directly.
# Run it on the host, in a terminal: ./deploy/prod/create-account.sh
#
# Like PolisOrbis's own sign-up form (client-admin landers/createuser.js), it
# stores md5(email as typed)@dummy.net, never the address itself; the sign-in
# form hashes the same way, so the email must be typed identically there.
set -eu

printf 'Name: '; read -r name
printf 'Email: '; read -r email
stty -echo; printf 'Password (8+ characters): '; read -r password; stty echo; echo

body=$(NAME="$name" EMAIL="$email" PASSWORD="$password" python3 -c '
import hashlib, json, os
dummy = hashlib.md5(os.environ["EMAIL"].encode()).hexdigest() + "@dummy.net"
print(json.dumps({"hname": os.environ["NAME"], "email": dummy,
                  "password": os.environ["PASSWORD"], "gatekeeperTosPrivacy": True}))')

code=$(printf '%s' "$body" | curl -s -o /dev/null -w '%{http_code}' \
  -H 'Origin: https://polis.democracyroutes.com' -H 'Content-Type: application/json' \
  --data-binary @- http://127.0.0.1:8192/api/v3/auth/new)

if [ "$code" = 200 ]; then
  echo "Created. Sign in at https://polis.democracyroutes.com/signin"
else
  echo "Failed (HTTP $code). See: ./deploy/polis.sh prod logs server" >&2
  exit 1
fi
