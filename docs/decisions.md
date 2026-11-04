# Decisions and open questions

Dates are absolute. Add to the top.

## Open

- **Database backups** for polis.democracyroutes.com: nightly `pg_dump`
  into the `backups` volume plus a copy off the host; retention to decide.
- **Polis statement length limit** to pass to Citizens for seed generation.
- **Results back into Citizens**: format and timing, once Citizens tranche 3
  exists.
- **Nextcloud, later**: Polis as an ExApp. Two candidates: a thin ExApp using
  the Democracy Routes Polis by default (one click, data on our servers), or
  an all-in-one Polis ExApp (one click, data in the organization's Nextcloud;
  needs the clients patched for the AppAPI path prefix, a one-container
  build, and a check that the participant cookie survives the proxy). Also
  open: a separate Polis ExApp or a section of the Citizens ExApp.

## Taken

- 2026-11-04, found by the agent: PolisOrbis's sandbox purge (cron in the
  server container, conversations deleted after 48 hours without changes)
  was active on the public instance and deleted the October conversations
  on 2 November. **Off for good** behind `PRUNE_ENABLED`, route blocked in
  nginx too. Recorded in `docs/production.md`.
- 2026-11-04, owner: **one repository, named Citizen-polis-orbis**, at
  github.com/Democracy-Routes/polisorbis, default branch `main`. The
  deployment (`deploy/`), the documentation (`docs/`) and the agent brief
  moved in from the separate, never-published project checkout; the fork is
  presented as a restructured version of Polis, with the PolisOrbis and
  Polis lineage stated in the README. The project checkout's history is
  kept in a git bundle on the host.
- 2026-10-29, owner: the fork gets its own privacy and terms pages
  (English and Italian), self-contained so any installation can use them
  without democracyroutes.com; operator details are build-time variables.
  Replaces the pol.is texts PolisOrbis still ships. Democracy Routes uses
  them instead of democracyroutes.com/privacy, which does not cover voting.
- 2026-10-29, owner: AI statement drafting inside the Polis admin page
  (plan in the project notes): provider-agnostic (any OpenAI-compatible
  API), off by default; the owner chose Ollama Cloud (`glm-5.3`) for our
  instance on 2026-10-29 after first naming Mistral; the organizer
  reviews a list before anything is added; only the organizer's request
  and the conversation's title and description are sent, never statements
  or votes.
- 2026-10-29, owner: a visual refresh matching democracyroutes.com (palette,
  self-hosted Space Grotesk), mobile-first, no structural change. Order of
  work: legal pages, AI drafting, refresh.
- 2026-10-29, owner: polis.democracyroutes.com goes live on this host once
  our own build is ready (done the same day). Team-only accounts (public
  sign-up blocked in nginx), voting open to anyone with a link. Fork public
  at github.com/Democracy-Routes/polisorbis, branch `democracyroutes`. Terms
  and Privacy link to democracyroutes.com/terms and /privacy.
- 2026-10-29, owner: **no bridge and no integration for now.** Statements
  go by hand: the organizer exports the CSV from Citizens and imports it in
  the Polis admin page. PolisOrbis 1.5.0 has no CSV import (seeds one at a
  time, 400 characters in the admin box); upstream Polis 2 has one
  (`/api/v3/comments-bulk`, column `comment_text`). Ported into our fork
  2026-10-29; it also accepts the Citizens columns `position,statement`.
- 2026-10-29, owner: Polis is used both on its own and with Citizens
  assemblies. Non-Nextcloud first; Nextcloud later. The bridge design
  (Citizens always calls it, a token per installation) is kept as the
  direction for when integration comes back.
- 2026-10-28, owner: **PolisOrbis** (Copernicani,
  gitlab.com/copernicani/polisorbis/codebase) is the Polis we run, starting
  from release 1.5.0. Reasons: classic Polis API (small bridge), EU-oriented
  and already stripped of most third-party calls, smallest memory footprint.
  Rejected: upstream Polis 2 (AWS, Anthropic, Auth0 and Simple Analytics to
  remove, fast-moving), Agora (separate product, US subprocessors, trademarked
  branding). Public instance later at polis.democracyroutes.com on its own VM.
- 2026-10-28: upstream's `nginx-proxy` is not used. The Polis server already
  serves the clients through `file-server`; TLS comes from our own front
  proxy. Locally the server listens on 127.0.0.1:8190.
- 2026-10-28: AGPL section 13 applies once we patch PolisOrbis: the public
  instance must link to the source of our fork.
- 2026-10-28, owner: Polis is self-hosted, in Europe, and must be GDPR
  friendly. The hosted pol.is service is out.
- 2026-10-28, owner: a separate project and repository for the Polis side;
  Citizens keeps the assembly side (seed generation, organizer review,
  export) as its tranche 3. Citizens tranche order: translation + standalone
  first, Polis seeds next, then OpenID Connect and notifications.
- 2026-10-28, owner: a public standalone Citizens will run at
  citizens.democracyroutes.com on its own VM, not on this host.
- 2026-10-28: statements reaching Polis carry no personal data and no
  transcript evidence. Enforced on both sides.
- 2026-10-29, owner: the bridge is a route on the Polis server
  (`POST /api/v3/citizens/import`) that Citizens calls with an API key
  issued per installation by the Polis operator; no separate bridge
  service. Keys are tied to team accounts, issued and revoked by script.
- 2026-10-29: the organizer pages are centred in a 72em container on
  laptops; the report and the voting page get phone layouts next (plan of
  2026-10-29).
- 2026-10-30: a conversation appears on the home page only when its
  organizer switches it on (`is_listed`); the anonymous listing by
  `context` that upstream allowed is closed because the Citizens imports
  set a guessable context.
- 2026-10-30, owner: the site is called "Polis" in its own pages; the
  operator name stays on the legal pages.
