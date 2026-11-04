#!/bin/sh
# SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Build the server and file-server images from this repository:
#   ./deploy/build-images.sh [server|file-server|all] [tag]
# Builds run with a memory cap because the host is short of RAM (docs/host.md).
set -eu

here=$(cd "$(dirname "$0")" && pwd)
src="$(cd "$here/.." && pwd)"
what=${1:-all}
tag=${2:-1.5.0-dr1}
cap="--memory 1500m --memory-swap 3000m"

if [ "$what" = server ] || [ "$what" = all ]; then
  DOCKER_BUILDKIT=0 docker build $cap --target prod --build-arg NODE_ENV=production \
    -t "citizens-polis/server:$tag" "$src/server"
fi

if [ "$what" = file-server ] || [ "$what" = all ]; then
  args=""
  while IFS= read -r line; do
    case "$line" in ''|'#'*) continue ;; esac
    args="$args --build-arg $(printf '%s' "$line" | sed 's/ /\\ /g')"
  done < "$here/branding.env"
  eval DOCKER_BUILDKIT=0 docker build $cap $args \
    --build-arg GIT_HASH="$(git -C "$src" rev-parse --short HEAD)" \
    --build-arg NODE_ENV=production \
    -f "$src/file-server/Dockerfile" -t "citizens-polis/file-server:$tag" "$src"
fi
