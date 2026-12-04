# The contract with Citizens

Written 2026-10-28 from the Citizens tree at `/root/NextCloud-Citizen`
(branch `feature/0.8`, version 0.8.0-alpha.1 live as `citizens-event:04aef87`).
Everything under "Planned" is Citizens tranche 3 of its 0.9 programme and is
not built yet. Everything under "Exists" can be read in the tree today.

## Exists: what an assembly produces

Citizens is a FastAPI + SQLite app (`citizens/`) with a Vue organizer
(`frontend/src`) and a phone recorder. It runs either as a Nextcloud ExApp
behind the AppAPI proxy (today) or standalone (planned, tranche 2).

Data model, per assembly:

- `Assembly` (`citizens/db/models/assembly.py`): id, name, `language`
  (one of en, it, de, fr, es), `created_by` (the organizer), rounds, tables.
- `Round` and `Table`: a round is one discussion slot, every table records it
  on one or more phones.
- `Finding` (`citizens/db/models/findings.py`):
  - `scope`: `table` (one table's finding) or `round` (a cluster across
    tables, with `source_finding_ids` and `mentioned_table_count`).
  - `type`: `proposal`, `agreement`, `disagreement`, `concern` and a few
    more, see `citizens/domain/analysis_schemas.py`.
  - `title` (up to 300 chars), `summary` (text), `support` (a level string).
  - `status`: `DRAFT`, `APPROVED`, `EDITED_AND_APPROVED`, `REJECTED`.
    Only the two approved statuses count as reviewed
    (`APPROVED_STATUSES` in `citizens/services/analysis.py`).
  - `evidence`: links to transcript segments (speaker label, start, end,
    text). Round findings borrow evidence from the table findings they
    cluster.
- The organizer reviews findings in the Analysis tab. API in
  `citizens/api/findings.py`: `GET /api/v1/rounds/{round_id}/findings`,
  `PUT /api/v1/findings/{id}`, `POST /api/v1/rounds/{round_id}/findings/approve`,
  `POST /api/v1/rounds/{round_id}/analyze`, `.../recluster`.
- A finding as the API returns it (`_finding_payload`):

```json
{
  "id": "uuid", "scope": "round", "type": "proposal",
  "title": "…", "summary": "…", "support": "…", "status": "APPROVED",
  "table_number": null, "mentioned_table_count": 4, "ai_model": "…",
  "reviewed_by": "organizer-id",
  "evidence": [{"segment_id": "…", "table_number": 3, "speaker": "S1",
                "start": 812.4, "end": 830.1, "text": "…"}]
}
```

Every organizer route needs an authenticated organizer. In Nextcloud mode
that is a Nextcloud session through the AppAPI proxy
(`/index.php/apps/app_api/proxy/citizens/...`); there is no API token an
external service can use today. Standalone mode (planned) adds session
cookies and OpenID Connect, still no service tokens. **Assume the bridge
receives files exported by the organizer, not that it calls the Citizens
API**, until Citizens decides otherwise.

The AI analysis prompts already write in the assembly language
(`LANGUAGE_NAMES` in `citizens/services/analysis.py`), so seeds arrive in
the language of the room.

## Shipped in Citizens 0.9 (tranche 3): statement seeds

Table `statement_seeds` (migration 0040). From an assembly's **approved**
findings a job writes one to three statements per finding: one idea each,
declarative, neutral voice, no names, no table numbers, no quotations, in the
assembly language. Target length is under 140 characters; the hard limit is
400 (the PolisOrbis seed box limit), enforced on save. Near duplicates are
merged. The organizer reviews them in Results -> "Polis seeds": edit,
approve, reject, reorder, add by hand, delete, regenerate (regeneration
replaces only untouched drafts). Statuses: `DRAFT | APPROVED | REJECTED |
EXPORTED`. Export is available only when every statement is approved or
rejected and at least one is approved; the exported ones become `EXPORTED`.
When the analysis is re-run, statements written from a replaced finding keep
their text, lose the link and are flagged stale. Works in Nextcloud and
standalone mode.

Export, the input of this project, downloaded as
`<assembly>-statements.csv` or `<assembly>-statements.json`. Positions are
renumbered 1..n over the exported statements.

CSV: UTF-8, header row, RFC 4180 quoting:

```
position,statement
1,"Il comune dovrebbe pubblicare ogni anno il bilancio in forma leggibile."
2,"Le assemblee cittadine dovrebbero avere un seguito vincolante."
```

JSON:

```json
{
  "schema": "citizens.statement-seeds/1",
  "assembly": {"name": "…", "language": "it"},
  "exported_at": "2026-11-15T10:12:00Z",
  "statements": [
    {"position": 1, "statement": "…"},
    {"position": 2, "statement": "…"}
  ]
}
```

The file carries statement text only: no evidence, no transcript, no
participant data, no table numbers and no Citizens ids. The only identifier
is the assembly **name** (and language); there is no assembly id or date, so
the bridge cannot report a conversation back by id. Note the field is
`statement`, not `text` as an earlier draft of this document said.

The organizer can still paste the statements into the Polis admin "seed
comments" box or upload the CSV there. The direct push (output B) exists
since 2026-10-29: see "The import call" below. Citizens' unused
`polis_conversation_id` column is where the returned id goes.

## The import call (Polis side, done)

`POST https://polis.democracyroutes.com/api/v3/citizens/import`, header
`Authorization: Bearer <api key>` (issued per Citizens installation by the
Polis operator, `deploy/prod/create-apikey.sh`), body `application/json`:
the `statements.json` export **unchanged**, with optional extra fields:

```json
{
  "schema": "citizens.statement-seeds/1",
  "assembly": { "name": "Assemblea sul centro storico", "language": "it" },
  "exported_at": "2026-10-29T10:00:00Z",
  "statements": [ { "position": 1, "statement": "…" } ],
  "topic": "optional, default: assembly.name",
  "description": "optional, shown under the title, default empty",
  "strict_moderation": false,
  "reuse": true,
  "cycle_id": "optional-stable-cycle-uuid"
}
```

Response 200:

```json
{
  "conversation_id": "3hjm3feewj",
  "cycle_id": "optional-stable-cycle-uuid",
  "url": "https://polis.democracyroutes.com/3hjm3feewj",
  "moderation_url": "https://polis.democracyroutes.com/m/3hjm3feewj",
  "report_url": "https://polis.democracyroutes.com/report/r…",
  "created": true,
  "statements": {
    "added": 12, "skipped_duplicate": 0, "failed": 0,
    "results": [ { "position": 1, "status": "success", "tid": 0 } ]
  }
}
```

Rules:

- The conversation is created active, public, with the assembly name as
  topic, owned by the account the key belongs to. A report (analysis page)
  is created with it. The voting page shows itself in the participant's
  browser language; `assembly.language` is accepted and recorded but Polis
  has no per-conversation language setting.
- Idempotent per assembly name: a second call with the same name finds the
  existing conversation (`created: false`) and adds only statements whose
  text is new (`skipped_duplicate` counts the rest). Retrying after a
  network error is safe. `reuse: false` forces a new conversation.
- Optional `cycle_id` is 1–80 ASCII letters, digits, `_` or `-`, starting with a
  letter or digit. With it, reuse is scoped by API-key owner and
  `conversations.context = citizens:cycle:<cycle_id>` instead of the assembly
  name. Retries of that cycle return its conversation, and same-name cycles
  cannot collide. The response echoes `cycle_id` (null on legacy imports).
  A call with a valid cycle may use `statements: []` to start a conversation
  before statement generation. Without `cycle_id`, the existing normalized-name
  context and non-empty statement requirement are unchanged.
- Limits: 1–200 statements (0 only for the cycle start above), each 1–400 characters after trimming; the
  whole call is refused with 400 `polis_err_citizens_import_invalid` and a
  `details` list (`field`, `reason`) if any is out of range.
- No personal data: a statement containing an e-mail address, a phone
  number (8+ digits), a table reference (`tavolo 3`, `table 12`, `Tisch`,
  `mesa`) or wrapped in quotation marks (a verbatim quote) refuses the
  whole call with 400 `polis_err_citizens_import_personal_data` and the
  offending `position`s. Citizens should show these to the organizer.
- 401 without a key, 403 with a wrong one, 429 after 20 imports in an hour
  (`polis_err_citizens_import_rate_limited`).
- What Citizens should store per assembly: `conversation_id`, `url`,
  `moderation_url`, `report_url`, the time, and the `tid` per statement.

## The ping (Polis side, done 2026-11-13)

`GET https://polis.democracyroutes.com/api/v3/citizens/ping`, same header
`Authorization: Bearer <api key>`. Response 200 `{"ok": true, "owner_email":
"…", "instance": "https://polis.democracyroutes.com"}`; 401 without a key, 403
with a wrong one. Citizens' Settings "Test connection" calls it and shows the
owner. Citizens sends the statements since tranche 3c (2026-11-13): Settings
holds the instance URL and the key, the push runs as a job, the conversation
id and the three links are stored on the assembly and each statement keeps
its `tid`.

## The results call (Polis side, done 2026-12-03)

`GET https://polis.democracyroutes.com/api/v3/citizens/results/:conversation_id`,
with the same `Authorization: Bearer <api key>` as the import. The conversation
must belong to the key's owner. A missing conversation and another owner's
conversation both return 404 `polis_err_citizens_results_not_found`, so the
route does not disclose whether another owner has that id. No key returns 401;
an invalid key returns 403.

A ready response is HTTP 200, with schema `citizens.polis-results/1`:

```json
{
  "schema": "citizens.polis-results/1",
  "conversation": {"id": "3hjm3feewj", "topic": "Assemblea sul centro storico"},
  "generated_at": "2026-12-03T10:00:00.000Z",
  "calculation": {"status": "ready", "math_tick": 12},
  "participation": {"participants": 120, "voters": 100, "voters_in_analysis": 85},
  "votes": {"total": 900, "agree": 500, "disagree": 250, "pass": 150},
  "statements": [
    {"tid": 0, "text": "Il comune dovrebbe pubblicare il bilancio.",
     "agree": 80, "disagree": 10, "pass": 10,
     "group_informed_consensus": 0.82}
  ],
  "groups": [
    {"id": 0, "size": 45,
     "statements": [
       {"tid": 0, "agree": 40, "disagree": 2, "pass": 3,
        "representative": {
          "direction": "agree", "n_success": 40, "n_trials": 45,
          "p_success": 0.89, "p_test": 0.01, "repness": 0.7,
          "repness_test": 0.8, "best_agree": true
        }}
     ]}
  ],
  "consensus": {
    "agree": [
      {"tid": 0, "text": "Il comune dovrebbe pubblicare il bilancio.",
       "n_success": 80, "n_trials": 100, "p_success": 0.8, "p_test": 0.01}
    ],
    "disagree": []
  }
}
```

Fields:

- `generated_at` is the response time in UTC. `calculation.math_tick` identifies
  the Polis math result used, not the response time.
- `participants` is the conversation's participant count; `voters` is the
  number with at least one current vote; `voters_in_analysis` is the sum of the
  opinion-group sizes (participants who voted enough to enter the math).
- `votes` counts each participant's latest vote per statement. `statements`
  contains the moderated-in statements shown in the report, in ascending `tid`
  order, with those same current agree/disagree/pass counts.
- `group_informed_consensus` is Polis's group-aware consensus score, or null if
  unavailable. `consensus.agree` and `consensus.disagree` are the statements
  selected by Polis's consensus calculation, with its success/trial counts and
  probabilities.
- `groups` uses Polis's numeric group ids and sizes. Each group's `statements`
  list has its aggregate counts for every exported statement. Group counts cover
  only participants included in the math, so they need not add up to the overall
  statement counts. `representative` is null unless Polis selected the statement
  as representative of that group; otherwise it carries the existing
  representativeness direction, counts, probabilities, scores and `best_agree`
  marker. No clustering is recomputed by this route.

If no usable math exists yet (including an empty or partial result), the route
returns HTTP 202 with the same schema and `calculation: {"status":
"not_ready", "math_tick": null}`. Current participation, vote and statement
counts are still returned; every `group_informed_consensus` is null, `groups`
is empty, both consensus lists are empty, and `voters_in_analysis` is zero.
Citizens can retry later. Unexpected server failures return 500
`polis_err_citizens_results`.

This is an aggregate-only export. It never includes individual votes, e-mail
addresses, cookies, user/participant ids, xids, raw vote matrices, base
clusters, or participant-to-group mappings.

## The cluster-link call (Polis side, done 2026-12-03)

For explicitly consented participant links, `GET
https://polis.democracyroutes.com/api/v3/citizens/clusters/:conversation_id`
uses the same Bearer API key and owner check. Missing and wrong-owner
conversations return the same 404 `polis_err_citizens_clusters_not_found`.
Ready math returns HTTP 200:

```json
{
  "schema": "citizens.polis-clusters/1",
  "conversation_id": "3hjm3feewj",
  "cycle_id": "optional-cycle-uuid",
  "calculation": {"status": "ready", "math_tick": 12},
  "assignments": [{"xid": "participant-voting-code", "group_id": 0}],
  "ungrouped": ["linked-code-not-in-an-opinion-group"]
}
```

`cycle_id` comes from the `citizens:cycle:` import context and is null for a
legacy conversation. Incomplete math or an unavailable bid/participant mapping
returns HTTP 202 with `calculation.status = not_ready`, null `math_tick`, and
empty assignments/ungrouped lists. The route reads the existing PCA and
bid-to-participant data; it does not calculate clusters.

The response contains no individual votes, vote history, emails, names,
profiles, cookies, participant ids or raw matrices. It does not enable an xid
whitelist: anonymous voting and voting without a personal link remain allowed.
Citizens issues random xids only after explicit consent, stores their hashes
plus an encrypted vault value, and uses the returned assignments for optional
table previews.

## What the bridge must provide

1. Import a `statements.json` (or CSV) and create a Polis conversation with
   those statements as seed comments, in the assembly language, with the
   assembly name as the topic. Return the conversation id and the public URL.
2. Idempotency: importing the same export twice must not duplicate seeds.
   Key on assembly name plus statement text (the export has no assembly id), or on the Polis comment ids kept
   from the first import.
3. A record, per assembly, of conversation id, URL, import time and the
   statements sent, so Citizens can later ask for it.
4. Export of Polis results for an assembly in the documented
   `citizens.polis-results/1` JSON above (consensus statements, group-informed
   statements, participation counts), ready for Citizens to import into its
   report.

## Questions for the Citizens side

Write new ones in `docs/decisions.md`. Open now:

- ~~The Polis statement length limit~~: settled, 140 soft / 400 hard.
- ~~Whether Citizens should push directly~~: the import call above is
  ready; Citizens tranche 3 calls it with the key in its environment.
- Whether Citizens wants to send a `description` (it is shown under the
  title on the voting page) and whether the organizer should be able to
  choose `strict_moderation`.
- The result-import format Citizens will accept (to be defined with
  Citizens tranche 3 or later).

## Verified: the PolisOrbis 1.5.0 API the bridge uses

Checked 2026-10-28 against the local install (`deploy/polis.sh local`,
images `registry.gitlab.com/copernicani/polisorbis/codebase/*:1.5.0`) and the
route table in `server/app.ts`.

- Authentication is a session cookie. `POST /api/v3/auth/new` (JSON
  `hname`, `email`, `password`, `gatekeeperTosPrivacy: true`) creates an
  owner account and sets it; `POST /api/v3/auth/login` (`email`, `password`)
  logs in. API keys exist (`Authorization: Bearer <key>` on the fork, or
  HTTP Basic with the key as user name) but PolisOrbis has no way to issue
  one; the fork adds `deploy/prod/create-apikey.sh`. The cookie domain is taken from the
  `Origin` header (`cookieDomain` in `server/src/utils/cookies.ts`), so a
  non-browser client must send `Origin: <instance URL>`, or the cookie comes
  back for `.<hostname:port>` and is dropped. In production set
  `DOMAIN_OVERRIDE` to the public hostname.
- PolisOrbis's admin forms never send the email: sign-up and sign-in post
  `md5(email, trimmed and lowercased)@dummy.net` (`client-admin/src/components/landers/`
  `signin.js`, `createuser.js`). An API client must do the same, or its
  account cannot sign in from the website.
- `POST /api/v3/conversations` (JSON `topic`, `description`, `is_active`,
  `is_draft`) returns `{"url": "<instance>/<id>", "conversation_id": "<id>"}`.
- `POST /api/v3/comments` (JSON `conversation_id`, `txt` up to 997
  characters, `is_seed: true`, `vote: 0`) returns `{"tid": 0, ...}`. The
  `tid` is the Polis comment id to keep for idempotency.
- `GET /api/v3/comments?conversation_id=<id>` lists comments with `tid`,
  `txt` and `is_seed`; it needs no login for a public conversation.
- Statement length: the server accepts up to 997 characters. The
  participation client's own limit is still to check before answering the
  length question.

- Fork additions (branch `democracyroutes`): `POST /api/v3/citizens/import`
  (above); `POST /api/v3/comments-bulk`
  (JSON `conversation_id`, `csv` with header `position,statement` or
  `comment_text`; returns per-row `success|skipped|error`); `GET
  /api/v3/ai/status` (`{enabled, provider}`); `POST
  /api/v3/ai/draft-statements` (JSON `conversation_id`, `request`, `count`
  1–40, optional `language`, `kept[]`, `instruction`; returns
  `{statements[], provider}`, nothing stored; moderators only).

Third-party requests left in the 1.5.0 demo image with every option off:
the report page loads d3 from `d3js.org` and Font Awesome from
`maxcdn.bootstrapcdn.com`. The admin and participation pages load nothing
external.
