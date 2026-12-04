// SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Owner-only xid -> Polis opinion-group mapping for consented Citizens links.
// This selects fields from existing math; it does not run or duplicate clustering.

import fail from "../utils/fail";
import logger from "../utils/logger";

type Helpers = {
  pgQueryP_readOnly: (query: string, params: any[]) => PromiseLike<any>;
  getPca: (zid: any, mathTick: number) => PromiseLike<any>;
  getBidIndexToPidMapping: (zid: number, mathTick: number) => PromiseLike<any>;
  getXids: (zid: any) => PromiseLike<any>;
};

function cycleId(context: any): string | null {
  const prefix = "citizens:cycle:";
  return typeof context === "string" && context.startsWith(prefix) ? context.slice(prefix.length) : null;
}

export function makeHandleGetCitizensClusters(h: Helpers) {
  return async function handle_GET_citizens_clusters(
    req: { p: { uid?: any }; params: { conversation_id?: string } },
    res: any
  ) {
    const uid = req.p && req.p.uid;
    if (!uid) {
      fail(res, 401, "polis_err_auth_token_not_supplied");
      return;
    }
    try {
      const rows = await h.pgQueryP_readOnly(
        "select c.zid, c.owner, c.context, z.zinvite from conversations c " +
          "join zinvites z on z.zid = c.zid where z.zinvite = ($1);",
        [req.params.conversation_id]
      );
      const conversation = rows && rows[0];
      if (!conversation || Number(conversation.owner) !== Number(uid)) {
        fail(res, 404, "polis_err_citizens_clusters_not_found");
        return;
      }
      const base = {
        schema: "citizens.polis-clusters/1",
        conversation_id: conversation.zinvite,
        cycle_id: cycleId(conversation.context),
      };
      const [pca, bidMapping] = await Promise.all([
        h.getPca(conversation.zid, -1),
        h.getBidIndexToPidMapping(conversation.zid, -1),
      ]);
      const math = pca && pca.asPOJO;
      const groups = math && math["group-clusters"];
      const baseIds = math && math["base-clusters"] && math["base-clusters"].id;
      const bidToPid = bidMapping && !bidMapping.message && bidMapping.bidToPid;
      if (!Array.isArray(groups) || !groups.length || !Array.isArray(baseIds) || !Array.isArray(bidToPid)) {
        res.status(202).json({
          ...base,
          calculation: { status: "not_ready", math_tick: null },
          assignments: [],
          ungrouped: [],
        });
        return;
      }

      const xidRows = await h.getXids(conversation.zid);
      const xidByPid: { [pid: string]: string } = {};
      (xidRows || []).forEach((row: any) => {
        if (row && row.xid !== null && typeof row.xid !== "undefined") {
          xidByPid[String(row.pid)] = String(row.xid);
        }
      });
      const bidToIndex: { [bid: string]: number } = {};
      baseIds.forEach((bid: any, index: number) => {
        bidToIndex[String(bid)] = index;
      });
      const assignments: Array<{ xid: string; group_id: number }> = [];
      const assigned = new Set<string>();
      groups.forEach((group: any) => {
        (group.members || []).forEach((bid: any) => {
          const index = bidToIndex[String(bid)];
          const pids = (typeof index === "number" && bidToPid[index]) || [];
          pids.forEach((pid: any) => {
            const xid = xidByPid[String(pid)];
            if (xid && !assigned.has(xid)) {
              assigned.add(xid);
              assignments.push({ xid, group_id: Number(group.id) });
            }
          });
        });
      });
      assignments.sort((a, b) => a.xid.localeCompare(b.xid) || a.group_id - b.group_id);
      const ungrouped = Object.keys(xidByPid)
        .map((pid) => xidByPid[pid])
        .filter((xid) => !assigned.has(xid))
        .sort();
      res.json({
        ...base,
        calculation: { status: "ready", math_tick: Number(math.math_tick) || null },
        assignments,
        ungrouped,
      });
    } catch (err) {
      logger.error("polis_err_citizens_clusters", err);
      fail(res, 500, "polis_err_citizens_clusters");
    }
  };
}
