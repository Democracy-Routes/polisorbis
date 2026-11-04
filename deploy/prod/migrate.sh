#!/bin/sh
# SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Apply the fork's database changes to a running stack. PolisOrbis runs its
# SQL migrations only when a database is first created, so changes made
# after that go here. Every file in deploy/sql/ is idempotent and is run
# in name order; running the script twice is harmless.
#   ./deploy/prod/migrate.sh                 # production
#   POLIS_ENV=local ./deploy/prod/migrate.sh # local stack
set -eu
env="${POLIS_ENV:-prod}"
db="citizens-polis-${env}_postgres_1"
here="$(cd "$(dirname "$0")/.." && pwd)"
for f in "$here"/sql/*.sql; do
  printf '%s: ' "$(basename "$f")"
  docker exec -i "$db" psql -U postgres -d polis -v ON_ERROR_STOP=1 -q < "$f" && echo ok
done
