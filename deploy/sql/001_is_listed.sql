-- SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Conversations the organizer chose to show on the home page. Idempotent;
-- applied by deploy/prod/migrate.sh (PolisOrbis has no migration runner).
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS is_listed BOOLEAN NOT NULL DEFAULT FALSE;
