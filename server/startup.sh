#!/bin/bash
set -euo pipefail

# PolisOrbis's sandbox purge: a cron job that deletes every conversation not
# modified for PRUNE_OLDER_THAN seconds (48 hours by default) and the users
# left without one. Off unless PRUNE_ENABLED=true: on a real installation it
# destroys the data (it did, on 2026-11-02).
if [ "${PRUNE_ENABLED:-false}" = "true" ]; then
  PRUNE_SCHEDULE="${PRUNE_SCHEDULE:-0 3 * * *}"
  echo "$PRUNE_SCHEDULE root /usr/local/bin/prune.sh >/proc/1/fd/1 2>/proc/1/fd/2" > /etc/cron.d/polis-prune
  chmod 0644 /etc/cron.d/polis-prune
  echo "Starting cron daemon (prune schedule: $PRUNE_SCHEDULE, older than ${PRUNE_OLDER_THAN:-172800} s)..."
  cron
else
  rm -f /etc/cron.d/polis-prune
  echo "Prune job off (PRUNE_ENABLED is not true): conversations are kept."
fi

exec "$@"
