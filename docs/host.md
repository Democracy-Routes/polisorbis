# The machine this project is developed on

Measured 2026-10-28. Re-measure before trusting these numbers.

- 4 cores, 5.9 GB RAM, 16 GB swap file with 3.5 GB in use, 105 GB free on
  `/`. Memory is the constraint, CPU is idle.
- 29 containers running, about 1.9 GB together, most without a memory
  limit. Groups: Democracy Routes platform (17 containers, about 710 MiB,
  includes `dr-proxy`, the nginx that fronts the host), Nextcloud stack
  (about 310 MiB), Citizens event and online instances (about 340 MiB),
  podcast, blog, RSS and studio apps (about 500 MiB).
- About 2.2 GB outside Docker: agent sessions, an IDE server, a Node
  server, two Next.js apps and a gunicorn app.
- 16 GB of unused Docker image layers and 21 stopped containers could be
  pruned. Ask the owner before pruning, other projects may rely on them.

## Rules for this project on this host

- Every container you start gets `--memory` and `--memory-swap`. A Polis
  stack is several services; start it only after checking `free -m`, and
  stop it when you finish a session.
- Do not touch `nc_app_citizens` (the live Citizens event instance) or the
  Nextcloud stack. They belong to the Citizens project.
- Ports: check `docker ps` and `ss -ltn` before binding any. Corrected
  2026-10-29: 80 and 443 belong to the host's own nginx, not `dr-proxy`
  (which listens on 127.0.0.1:8088). 443 is a stream demux
  (`/etc/nginx/streams.d/turn443.conf`) that sends every HTTPS name to
  127.0.0.1:8443 with proxy_protocol; vhosts live in `/etc/nginx/sites-*`
  with Let's Encrypt certificates from certbot.
- 2026-10-29, owner: the public Polis runs here after all, at
  polis.democracyroutes.com (`docs/production.md`). Its stack
  (`citizens-polis-prod`, about 600 MB, capped at 1.7 GB) stays up; the
  local stack is for tests and runs only while prod is stopped or memory
  allows. Image builds need about 1.5 GB: stop the local stack first.
