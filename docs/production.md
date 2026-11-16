# polis.democracyroutes.com

The public Polis runs on the shared host (owner's decision, 2026-10-29), as
one more site behind the host nginx. **Live since 2026-10-29**, certificate
from Let's Encrypt (renewed by the host's certbot timer). Run either the `prod` or the `local`
stack, not both: the host is short of RAM (`docs/host.md`).

## What runs

- `deploy/polis.sh prod up`: PolisOrbis 1.5.0 with our server and file-server
  images (`deploy/build-images.sh`), Copernicani's math and Postgres images,
  memory caps, `restart: unless-stopped`, the server on 127.0.0.1:8192.
- `deploy/prod/.env` (git-ignored, written on first run): `DEV_MODE=false`,
  `DOMAIN_OVERRIDE=polis.democracyroutes.com`, fresh database and math
  passwords, every outbound service off (no email, translation, analytics,
  spam check, social login).
- `deploy/prod/nginx/polis.democracyroutes.com`: the host nginx site. It
  refuses public sign-up (`POST /api/v3/auth/new` and `/createuser`), so
  only the team has accounts. Voting stays open to anyone with a link.
- Branding (`deploy/branding.env`): Democracy Routes name and logo, source
  link to github.com/Democracy-Routes/polisorbis (AGPL section 13).
- Legal pages: `/privacy` and `/tos` are built into the fork (English and
  Italian, `client-admin/src/content/*.md`), written from what the software
  does, and name the operator from the `P_OPERATOR_*` values in
  `deploy/branding.env`. Missing values show as "[not set]" on the page, and
  the operator block becomes a red warning until name and email are set.
  `P_TOS_URL` / `P_PRIVACY_POLICY_URL` override them with external pages.
  The texts are a description, not legal advice: have them reviewed.

## First activation

1. Build the images: `./deploy/build-images.sh all`.
2. Start: `./deploy/polis.sh prod up`; check
   `curl -s http://127.0.0.1:8192/api/v3/testConnection`.
3. Certificate. Put only the port-80 server block in
   `/etc/nginx/sites-available/polis.democracyroutes.com`, link it into
   `sites-enabled`, `nginx -t && systemctl reload nginx`, then
   `certbot certonly --nginx -d polis.democracyroutes.com`.
4. Copy the full site file over it, `nginx -t && systemctl reload nginx`.
5. Create the team accounts on 127.0.0.1:8192 (sign-up is blocked publicly);
   see "Team accounts" below.

## Team accounts

Sign-up only works from the host itself. In a terminal on the host:

```
./deploy/prod/create-account.sh
```

It asks for name, email and password and posts them to 127.0.0.1:8192.
Like PolisOrbis's own forms it stores `md5(email, trimmed and lowercased)@dummy.net`, not
the address; capitals and spaces around it do not matter (since 2026-11-04;
before, a phone keyboard's capital first letter made sign-in fail). Polis
cannot email anyone, by design.

There is no outgoing email, so the admin page's reset form cannot work.
Change a password on the host with `./deploy/prod/reset-password.sh`.

## Look and feel

The fork carries a visual refresh (2026-10-29): the democracyroutes.com
palette and self-hosted Space Grotesk/Fraunces fonts, pill vote buttons with
44px tap targets and visible keyboard focus, and phone-friendly admin pages
(no horizontal scrolling at 390px). A polish pass the same day (fork commit
`c6af78c`) tidied the voting page (heading, statement card with a
remaining-count badge, help texts, write box, footer links, favicon and
title from the branding variables) and the organizer pages (one scrollable
nav row on phones, labelled sign-in, quiet Delete). PolisOrbis's own
"rate your experience" survey is off unless `P_ORBIS_RATING=true` at build
time. Tokens and the three files that hold them are listed in
`docs/branding.md`; another installation rebrands by editing
those values and rebuilding the file-server image.

The report (`/report/<id>`, linked from the organizer's Report tab) was
rebuilt on 2026-10-29 for phones: sticky header with the conversation
topic and a section nav, stat tiles, a divisiveness beeswarm that fits its
box, the opinion map scaled with legible labels, and every statement as a
row of stacked bars (agree, disagree, pass, did not see) per opinion
group. The numbers are the ones upstream computed; only the presentation
changed. Custom group names set on the report (`label_group_N`) are used
everywhere; otherwise "Group A", "Group B".

On a phone (body up to 600px) opened directly, not inside an iframe, the
voting page runs in "app mode" since 2026-10-30 (swipe right to agree, left
to disagree; Disagree is the left button and Agree the right one, like
the swipe; on every load the first statement runs a short hint showing both
ways to vote; the buttons still work and, since
2026-11-13, send the card off the same way; while dragging, the card tilts,
tints and shows an Agree or Disagree stamp, and two decorative slivers under
it make a deck; the next statement is not prefetched): the topic on one line, a
bottom tab bar (Vote, Write, Groups, Info) and no page scrolling; the
statement card fills the screen and long statements scroll inside it. The
same markup serves every layout; `participation.js` sets `body.appMode`
and the pane in `data-pane`, the rest is CSS. Embedded pages keep the long
layout because the host page controls the iframe's height.

On phones the report shows a summary first and one section per screen
(swipe sideways or use the icon nav); statement rows show the overall bar
and open the per-group bars on tap; the map zooms with a pinch. Laptops keep
the single-page layout.

Languages: the voting page ships 22 UI languages from upstream (browser
language or `?ui_lang=xx`; Italian is partial, 68 of 121 strings), the
organizer pages are English only, the report and the privacy and terms
pages are English and Italian (browser language, or `?lang=it`).

The organizer pages (2026-10-30): one top bar with Conversations,
Account and Sign out; the list shows one card per conversation with its
status, participant count and links to its three sections. A conversation
has **Set up** (title, description, open/closed, seed statements by hand,
CSV or AI, what participants can do, moderation and login rules, delete at
the bottom), **Moderate** (to review / accepted / rejected) and **Results**
(the public link with a copy button, live numbers, the report link). The
old `/m/<id>/share`, `/stats` and `/reports` addresses open Results.

The "Back to the start" button participants see after the last statement
goes to `P_HOME_URL` in `deploy/branding.env` (default `/home`, the Polis
home page); the logo keeps pointing at `P_LOGO_URL`.

## AI drafting

Organizers can ask a language model to draft seed statements from the
conversation's configuration page ("Draft statements with AI"). Off until
the server has a provider. The server speaks the OpenAI chat-completions
protocol, so any provider with that API works; add to `deploy/prod/.env`:

```
AI_PROVIDER_BASE_URL=https://ollama.com/v1
AI_PROVIDER_API_KEY=<key from the provider, never in git or chat>
AI_MODEL=glm-5.3
```

then `./deploy/polis.sh prod up` (a plain `docker restart` keeps the old
environment). The privacy page asks the server which provider is in use, so
no rebuild is needed; for a provider the server does not know, set
`AI_PROVIDER_NAME`, `AI_PROVIDER_REGION` and `AI_PROVIDER_PRIVACY_URL` too.
In use since
2026-10-29: Ollama Cloud with `glm-5.3`, about 5 s for 5 statements.
Other presets: Mistral `https://api.mistral.ai/v1`; OpenAI
`https://api.openai.com/v1`; Anthropic's
OpenAI-compatible endpoint `https://api.anthropic.com/v1`; Gemini
`https://generativelanguage.googleapis.com/v1beta/openai`; Ollama Cloud
`https://ollama.com/v1`; a local Ollama `http://<host>:11434/v1` with no key;
vLLM, Groq, OpenRouter with their `/v1` URL. Exercised so far: Ollama
Cloud and the fake test provider. `AI_JSON_MODE=on|off` overrides the
automatic JSON-mode choice (on for Mistral and OpenAI).

What is sent: the organizer's request, the conversation's title and
description, and on a refinement the statements the organizer kept. Never
participants' statements or votes. Nothing is stored by the server; the
organizer reviews the list and adds statements through the CSV route.
Budget: 30 drafts per organizer per hour. Switch off by blanking
`AI_PROVIDER_BASE_URL`.

## Citizens import API

A Citizens installation creates the Polis conversation and its seed
statements with one call, `POST /api/v3/citizens/import` (contract in
`docs/citizens-integration.md`). It authenticates with an API key tied to a
team account; the conversations it creates belong to that account and show
up in its list like any other.

- Issue a key: `./deploy/prod/create-apikey.sh <email>`. The key is printed
  once; hand it to the Citizens operator for its environment, never through
  git or chat. One key per Citizens installation, on its own team account
  if you want to tell them apart.
- Revoke: `./deploy/prod/delete-apikey.sh <email>` (all keys of that
  account), then issue a new one.
- Limits: 20 imports per key per hour, 200 statements per import, 400
  characters per statement. Statements with an e-mail address, a phone
  number, a table reference ("tavolo 3", "table 12") or that are a verbatim
  quote are refused as a whole (HTTP 400 with the positions), the second
  line of the no-personal-data rule after Citizens' own.
- Re-importing the same assembly adds only the statements that are new
  (the conversation is found by the assembly name) unless Citizens sends
  `reuse: false`.
- The public nginx does not block the route; a wrong or missing key gets
  403 or 401.

## Database changes

PolisOrbis runs its SQL migrations only when the database is first created,
and the Postgres image is upstream's. Changes the fork needs afterwards live
in `deploy/sql/*.sql` (idempotent) and are applied with

```
./deploy/prod/migrate.sh                  # POLIS_ENV=local for the local stack
```

Run it after `polis.sh prod up` whenever the changelog mentions a database
change. First one (2026-10-30): `conversations.is_listed`.

## Home page listing

In a conversation's Set up page, "Appear on the home page of this site"
lists it on `/home` while it is open: title, description, participant
count, a Vote button and, when a report exists, the results link. The list
comes from the public `GET /api/v3/listed-conversations` (cached 30 s).
Nothing is listed unless an organizer switches it on. Listing conversations
by `context` without a login, which upstream allowed, is refused since the
same day.

## Updating

1. Change the code, commit, push to github.com/Democracy-Routes/polisorbis
   (the source link in the footer must match what runs).
2. `./deploy/build-images.sh all` (stop the local stack first if it runs).
3. `./deploy/polis.sh prod up`.

## The purge that deleted the data (2026-11-02)

PolisOrbis is built for a sandbox: `server/startup.sh` installs a cron job
(`PRUNE_SCHEDULE`, default 03:00 daily) that posts to `/api/v3/prune`,
which deletes every conversation not modified for `PRUNE_OLDER_THAN`
seconds (default 48 hours) and the users left without conversations or
votes. It ran here unnoticed from 29 October and removed the first
conversations on 2 November. Since 4 November the job and the route only
exist when `PRUNE_ENABLED=true`; `deploy/prod/compose.override.yml`,
`deploy/local/compose.override.yml` and the generated `.env` set it to
false, and the nginx site answers 403 on the route. Never set it to true
on an installation whose data matters. After a server image rebuild the
container must log "Prune job off" at start.

## Before relying on it

- **Backups**: none exist yet, which is why the purge was unrecoverable.
  A nightly `pg_dump` into the `backups` volume and a copy off the host
  are the next thing to add.

- Check that democracyroutes.com/privacy covers Polis: votes on statements
  can reveal political opinions (GDPR Art. 9).
