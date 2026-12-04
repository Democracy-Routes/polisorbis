// SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// GET /api/v3/citizens/results/:conversation_id exports aggregate Polis
// results to the Citizens installation whose API key owns the conversation.

import fail from "../utils/fail";
import logger from "../utils/logger";

type Helpers = {
  pgQueryP_readOnly: (query: string, params: any[]) => PromiseLike<any>;
  getPca: (zid: any, mathTick: number) => PromiseLike<any>;
};

type Statement = {
  tid: number;
  text: string;
  agree: number;
  disagree: number;
  pass: number;
  group_informed_consensus: number | null;
};

function asNumber(value: any): number {
  const n = Number(value);
  return isFinite(n) ? n : 0;
}

function nullableNumber(value: any): number | null {
  if (value === null || typeof value === "undefined" || value === "") return null;
  const n = Number(value);
  return isFinite(n) ? n : null;
}

function readyMath(math: any): boolean {
  if (!math) return false;
  const required = ["group-clusters", "group-votes", "consensus", "repness", "group-aware-consensus"];
  return (
    required.every((key) => typeof math[key] !== "undefined" && math[key] !== null) &&
    Array.isArray(math.consensus.agree) &&
    Array.isArray(math.consensus.disagree) &&
    Object.keys(math["group-votes"]).length > 0
  );
}

function representativeResult(entry: any) {
  return {
    direction: entry["repful-for"],
    n_success: asNumber(entry["n-success"]),
    n_trials: asNumber(entry["n-trials"]),
    p_success: nullableNumber(entry["p-success"]),
    p_test: nullableNumber(entry["p-test"]),
    repness: nullableNumber(entry.repness),
    repness_test: nullableNumber(entry["repness-test"]),
    best_agree: !!entry["best-agree"],
  };
}

export function makeHandleGetCitizensResults(h: Helpers) {
  return async function handle_GET_citizens_results(
    req: { p: { uid?: any }; params: { conversation_id?: string } },
    res: any
  ) {
    const uid = req.p && req.p.uid;
    if (!uid) {
      fail(res, 401, "polis_err_auth_token_not_supplied");
      return;
    }

    try {
      const conversationId = req.params.conversation_id;
      const conversations = await h.pgQueryP_readOnly(
        "select c.zid, c.owner, c.topic, c.strict_moderation, c.participant_count, z.zinvite " +
          "from conversations c join zinvites z on z.zid = c.zid where z.zinvite = ($1);",
        [conversationId]
      );
      const conversation = conversations && conversations[0];
      if (!conversation || Number(conversation.owner) !== Number(uid)) {
        fail(res, 404, "polis_err_citizens_results_not_found");
        return;
      }

      const zid = conversation.zid;
      const moderationThreshold = conversation.strict_moderation ? 0 : -1;
      const [statementRows, voteRows, pca] = await Promise.all([
        h.pgQueryP_readOnly(
          "select c.tid, c.txt, " +
            "coalesce(sum((v.vote = 1)::int), 0) as agree, " +
            "coalesce(sum((v.vote = -1)::int), 0) as disagree, " +
            "coalesce(sum((v.vote = 0)::int), 0) as pass " +
            "from comments c left join votes_latest_unique v on v.zid = c.zid and v.tid = c.tid " +
            "where c.zid = ($1) and c.mod > ($2) group by c.tid, c.txt order by c.tid;",
          [zid, moderationThreshold]
        ),
        h.pgQueryP_readOnly(
          "select count(*) as total, count(distinct pid) as voters, " +
            "coalesce(sum((vote = 1)::int), 0) as agree, " +
            "coalesce(sum((vote = -1)::int), 0) as disagree, " +
            "coalesce(sum((vote = 0)::int), 0) as pass " +
            "from votes_latest_unique where zid = ($1);",
          [zid]
        ),
        h.getPca(zid, -1),
      ]);

      const math = pca && pca.asPOJO;
      const ready = readyMath(math);
      const groupConsensus = ready ? math["group-aware-consensus"] || {} : {};
      const statements: Statement[] = (statementRows || []).map((row: any) => ({
        tid: asNumber(row.tid),
        text: String(row.txt),
        agree: asNumber(row.agree),
        disagree: asNumber(row.disagree),
        pass: asNumber(row.pass),
        group_informed_consensus: ready ? nullableNumber(groupConsensus[row.tid]) : null,
      }));
      const statementsByTid: { [tid: string]: Statement } = {};
      statements.forEach((statement) => {
        statementsByTid[String(statement.tid)] = statement;
      });

      const consensus: { agree: any[]; disagree: any[] } = { agree: [], disagree: [] };
      const groups: any[] = [];
      let votersInAnalysis = 0;
      if (ready) {
        (["agree", "disagree"] as const).forEach((direction) => {
          math.consensus[direction].forEach((entry: any) => {
            const statement = statementsByTid[String(entry.tid)];
            if (!statement) return;
            consensus[direction].push({
              tid: statement.tid,
              text: statement.text,
              n_success: asNumber(entry["n-success"]),
              n_trials: asNumber(entry["n-trials"]),
              p_success: nullableNumber(entry["p-success"]),
              p_test: nullableNumber(entry["p-test"]),
            });
          });
        });

        const groupVotes = math["group-votes"];
        Object.keys(groupVotes)
          .sort((a, b) => Number(a) - Number(b))
          .forEach((gid) => {
            const group = groupVotes[gid];
            const size = asNumber(group["n-members"]);
            votersInAnalysis += size;
            const representativeByTid: { [tid: string]: any } = {};
            const groupRepness = math.repness[gid] || [];
            groupRepness.forEach((entry: any) => {
              representativeByTid[String(entry.tid)] = entry;
            });
            groups.push({
              id: asNumber(gid),
              size,
              statements: statements.map((statement) => {
                const counts = group.votes && group.votes[String(statement.tid)];
                const agree = asNumber(counts && counts.A);
                const disagree = asNumber(counts && counts.D);
                const representative = representativeByTid[String(statement.tid)];
                return {
                  tid: statement.tid,
                  agree,
                  disagree,
                  pass: counts ? asNumber(counts.S) - agree - disagree : 0,
                  representative: representative ? representativeResult(representative) : null,
                };
              }),
            });
          });
      }

      const votes = (voteRows && voteRows[0]) || {};
      res.status(ready ? 200 : 202).json({
        schema: "citizens.polis-results/1",
        conversation: { id: conversation.zinvite, topic: conversation.topic || "" },
        generated_at: new Date().toISOString(),
        calculation: { status: ready ? "ready" : "not_ready", math_tick: ready ? nullableNumber(math.math_tick) : null },
        participation: {
          participants: asNumber(conversation.participant_count),
          voters: asNumber(votes.voters),
          voters_in_analysis: votersInAnalysis,
        },
        votes: {
          total: asNumber(votes.total),
          agree: asNumber(votes.agree),
          disagree: asNumber(votes.disagree),
          pass: asNumber(votes.pass),
        },
        statements,
        groups,
        consensus,
      });
    } catch (err) {
      logger.error("polis_err_citizens_results", err);
      fail(res, 500, "polis_err_citizens_results");
    }
  };
}
