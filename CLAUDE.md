# Brief for the agent working in Citizen-polis-orbis

This repository is the whole thing: the Polis code (a restructured fork of
PolisOrbis 1.5.0, itself a fork of Polis), its deployment (`deploy/`) and
its documentation (`docs/`). Public at github.com/Democracy-Routes/polisorbis,
running at polis.democracyroutes.com. Read `README.md`, then
`docs/production.md` for how it runs, then the two documents below.

You are building the Polis side of an integration with Citizens, the
citizens' assembly recording and analysis app of Democracy Routes. The owner
is Philip (philip@decentsoftwa.re). Read this file, then
`docs/citizens-integration.md`, then `docs/decisions.md`, before doing
anything else.

## Mission

Make it possible that a citizens' assembly run with Citizens ends with a
Polis conversation seeded by what the tables said, so the wider public can
agree or disagree with the statements that came out of the room.

Two deliverables, in this order:

1. **A Polis that Democracy Routes controls.** Either a self-hosted Polis
   from https://github.com/compdemocracy/polis or a documented use of the
   hosted pol.is service. The first thing to establish is which of the two
   the owner wants, because the API available to the bridge depends on it
   (see decisions). Do not assume.
2. **The bridge.** Take the seed statements Citizens exports for an assembly
   (format in `docs/citizens-integration.md`), create the conversation in
   Polis, add the seeds as the conversation owner, return the conversation
   id and the public link. Later: fetch the Polis results and hand them back
   to Citizens.

## What Citizens already does, so you do not rebuild it

- Records every table of an assembly on phones, transcribes, and produces
  **findings** per round: proposals, agreements, disagreements, concerns,
  with a title, a summary, a support level, and quotes from the transcript as
  evidence. Round-level findings are already clustered across tables. The
  organizer reviews and approves them in Citizens.
- Will add (its tranche 3, planned, not yet built): a job that rewrites
  approved findings into short Polis-style statements, a review panel for
  the organizer, and an export of the approved statements as CSV and JSON.
  That export is your input. Its contract is in the integration doc. If you
  need a change in the contract, write it in `docs/decisions.md` as a
  question for the Citizens side; do not edit Citizens.

## Rules

- Never edit `/root/NextCloud-Citizen`. Read it as much as you like.
- Statements that reach Polis contain no personal data: no names, no table
  numbers, no quotes. Citizens enforces this at export, you enforce it again
  at import. Transcript evidence never leaves Citizens.
- Polis credentials, API keys and session tokens live in environment files
  that are git-ignored. Never commit them, never log them.
- Everything you build should run in Docker on this machine for development,
  but see `docs/host.md`: the host has 5.9 GB of RAM and is already using
  swap. Set a memory limit on every container you start and stop it when
  you are done with it. Polis upstream runs several services (server,
  math worker, Postgres, file server); check the memory before starting the
  whole stack.
- Keep the owner's tooling budget in mind: do mechanical work with cheaper
  sub-agents when your harness offers them, and do not read whole large
  files when a search will do.
- Licence is AGPL-3.0-or-later. Add the SPDX header Citizens uses to every
  new source file:
  `SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>` and
  `SPDX-License-Identifier: AGPL-3.0-or-later`.

## First session checklist (done; kept for the record, see `docs/decisions.md`)

1. Ask the owner which Polis: self-hosted here, self-hosted elsewhere, or
   hosted pol.is. Record the answer in `docs/decisions.md`.
2. Verify, against the real Polis chosen, which API calls an owner can make
   for creating a conversation and adding seed comments, and how
   authentication works. Write what you verified, with the Polis version,
   in the integration doc. Do not rely on memory of the Polis API; it has
   changed over the years and the hosted service and the self-hosted code
   differ.
3. Only then design the bridge. Prefer the smallest thing: a CLI that takes
   the Citizens export file and a conversation target, before any service.
4. Keep a `CHANGELOG.md` from the first commit.
