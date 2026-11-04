# Citizen-polis-orbis

A restructured Polis for citizens' assemblies, by
[Democracy Routes](https://democracyroutes.com). It runs at
**polis.democracyroutes.com** and is the Polis side of
[Citizens](https://github.com/Democracy-Routes/nextcloud-citizens), the
assembly recording and analysis app: the findings an assembly approves
become the seed statements of a conversation the wider public can vote on.

Polis is a real-time system for gathering and understanding what large
groups of people think, in their own words. People agree or disagree with
short statements, write their own, and the maths finds the opinion groups
and the statements that unite or divide them. Citizen-polis-orbis keeps
that engine and rebuilds everything around it: the voting page, the
organizer pages, the report, the home page, the deployment, and the way
statements get in.

This repository holds the whole thing: the code, the deployment
(`deploy/`) and the documentation (`docs/`). Everything is AGPL-3.0; see
the lineage and licence sections at the end.

## What is new

- **Voting page**: the democracyroutes.com look; on phones an app-style
  page with four panes (vote, write, groups, info), a bottom tab bar, no
  page scrolling, and swipe to vote (right agrees, left disagrees) with a
  one-time hint. Tablets, laptops and embeds keep the classic layout.
- **Report** (analysis page) rebuilt for phones and laptops: a summary
  first (strongest consensus, most divisive statement, groups,
  uncertainty), one section per screen on phones with swipe between them,
  statement rows as stacked bars per opinion group, a zoomable opinion
  map, English and Italian. The numbers are the ones Polis computes.
- **Organizer pages** rebuilt: one top bar, a card list of conversations,
  three sections per conversation (Set up, Moderate, Results), phone
  layouts, a copy link and live numbers.
- **Seed statements from Citizens**: `POST /api/v3/citizens/import` creates
  a conversation, its report and the seed statements from the Citizens
  export in one call, authenticated with an API key
  (`Authorization: Bearer <key>`); idempotent per assembly; refuses
  statements with personal data. Also a CSV upload (`comments-bulk`) and a
  textarea in the organizer page.
- **AI drafting of statements** from any OpenAI-compatible provider (Ollama
  Cloud, Mistral, OpenAI, a local Ollama…): the organizer describes the
  subject, reviews and edits the list, then adds it. Off until a provider
  is configured; the privacy page names the provider in use.
- **Home page** that lists the open conversations an organizer chose to
  show, with a Vote button and the results link.
- **Built-in privacy and terms pages** (English, Italian) filled from the
  operator variables, so an installation works standalone.
- **No requests to third parties** from any page; fonts are self-hosted.
- **PolisOrbis's sandbox purge is off**: upstream deletes conversations
  after 48 hours by default; here the job and its route only exist when
  `PRUNE_ENABLED=true`.
- **A self-hosting kit**: one script to run the local or the production
  stack with a memory cap on every container, one to build the images,
  one to apply database changes, scripts for team accounts and API keys,
  and an nginx site that blocks public sign-up.

## Layout

```
server/              API server (Node, TypeScript)
math/                the maths (Clojure)
client-participation the voting page
client-admin         organizer pages, home page, legal pages
client-report        the report
file-server/         serves the three clients
deploy/              polis.sh, build-images.sh, branding.env, local/ and
                     prod/ overrides, nginx site, account and key scripts,
                     sql/ and migrate.sh
docs/production.md   the runbook for polis.democracyroutes.com
docs/citizens-integration.md
                     the contract with Citizens: export format, import call
docs/decisions.md    decisions taken, questions still open
docs/branding.md     the design tokens and where they live
docs/host.md         the machine and its limits
CHANGELOG.md         what changed, newest first
CLAUDE.md            brief for the agent that works here
```

## Running it

**Locally** (Docker; memory caps on every container, about 1.7 GB in all):

```
./deploy/polis.sh local up        # down, ps, logs [service]
```

Listens on 127.0.0.1:8190. From a laptop: `ssh -L 8190:127.0.0.1:8190 <host>`
then http://localhost:8190/home (use `localhost`, the server's domain
whitelist refuses 127.0.0.1). The first run writes `deploy/local/.env`
(git-ignored) with fresh secrets and every outbound service off. The images
are built with

```
./deploy/build-images.sh [server|file-server|all]   # stop the local stack first
```

**Production**: `docs/production.md` is the runbook. In short:
`deploy/prod/.env` holds the secrets and the AI provider;
`deploy/branding.env` holds the public, build-time values (title, logo,
operator details for the legal pages, `P_HOME_URL` for the button after the
last statement); `./deploy/polis.sh prod up` recreates the containers;
`./deploy/prod/migrate.sh` applies the database changes; accounts are
created by script (`deploy/prod/create-account.sh`, public sign-up is
blocked at the proxy); `deploy/prod/create-apikey.sh <email>` issues an API
key for a Citizens installation.

PolisOrbis's own `docker-compose*.yml`, `Makefile` and `example.env` are
still here for the development workflow it documents.

## The Citizens import call

```
POST https://polis.democracyroutes.com/api/v3/citizens/import
Authorization: Bearer <key>
Content-Type: application/json

{ "schema": "citizens.statement-seeds/1",
  "assembly": { "name": "Assemblea sul centro storico", "language": "it" },
  "exported_at": "2026-10-29T10:00:00Z",
  "statements": [ { "position": 1, "statement": "…" } ] }
```

Returns `conversation_id`, `url`, `moderation_url`, `report_url` and one
result per statement. The full contract, limits and error codes are in
`docs/citizens-integration.md`.

## Languages

Voting page: 22 UI languages (browser language or `?ui_lang=xx`; Italian
partial). Report and legal pages: English and Italian (`?lang=it`).
Organizer pages: English.

## Lineage

Citizen-polis-orbis started in October 2026 from
[PolisOrbis 1.5.0](https://gitlab.com/copernicani/polisorbis/codebase) by
the Copernicani association, a GDPR-oriented fork of
[Polis](https://github.com/compdemocracy/polis) by the Computational
Democracy Project. The maths, the data model and the API are theirs; the
Postgres and maths images in use are Copernicani's published ones. Their
copyright notices stay in the files they wrote. The history of this
repository contains theirs.

## Licence

AGPL-3.0. Section 13 applies: the public instance links to this source in
its footer, so an installation that changes the code must publish its
changes. New files carry `SPDX-License-Identifier: AGPL-3.0-or-later`.
