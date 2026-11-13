// SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
// SPDX-License-Identifier: AGPL-3.0-only
//
// GET /api/v3/citizens/ping: the "Test connection" of Citizens' Settings.
// Authenticated with the same API key as the import; answers who the key
// belongs to and which instance this is, nothing else. Outside server.ts
// because that module shadows Promise with bluebird.

import fail from "../utils/fail";
import logger from "../utils/logger";

type Helpers = {
  pgQueryP: (query: string, params: any[]) => PromiseLike<any>;
  getServerNameWithProtocol: (req: any) => string;
};

export function makeHandleGetCitizensPing(h: Helpers) {
  return async function handle_GET_citizens_ping(req: { p: { uid?: any } }, res: any) {
    const uid = req.p && req.p.uid;
    if (!uid) {
      fail(res, 401, "polis_err_auth_token_not_supplied");
      return;
    }
    try {
      const rows = await h.pgQueryP("select email from users where uid = ($1);", [uid]);
      const owner_email = rows && rows.length ? rows[0].email : null;
      res.json({ ok: true, owner_email, instance: h.getServerNameWithProtocol(req) });
    } catch (err) {
      logger.error("polis_err_citizens_ping", err);
      fail(res, 500, "polis_err_citizens_ping");
    }
  };
}
