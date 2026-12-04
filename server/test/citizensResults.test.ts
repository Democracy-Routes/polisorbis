// SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
// SPDX-License-Identifier: AGPL-3.0-or-later

import { makeHandleGetCitizensResults } from "../src/routes/citizensResults";

function fakeRes() {
  const res: any = { statusCode: 200, body: null };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body: any) => {
    res.body = body;
    return res;
  };
  res.writeHead = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.end = (body: any) => {
    res.body = body;
    return res;
  };
  return res;
}

const mathResult = () => ({
  math_tick: "12",
  "group-clusters": [
    { id: 0, members: [10] },
    { id: 1, members: [11] },
  ],
  "group-votes": {
    0: {
      "n-members": 2,
      votes: {
        3: { A: 2, D: 0, S: 2 },
        4: { A: 0, D: 1, S: 2 },
      },
    },
    1: {
      "n-members": 1,
      votes: {
        3: { A: 0, D: 1, S: 1 },
        4: { A: 1, D: 0, S: 1 },
      },
    },
  },
  consensus: {
    agree: [{ tid: 3, "n-success": 8, "n-trials": 10, "p-success": 0.8, "p-test": 0.01 }],
    disagree: [{ tid: 4, "n-success": 5, "n-trials": 10, "p-success": 0.5, "p-test": 0.02 }],
  },
  repness: {
    0: [
      {
        tid: 4,
        "repful-for": "agree",
        "n-success": 1,
        "n-trials": 2,
        "p-success": 0.5,
        "p-test": 0.03,
        repness: 0.7,
        "repness-test": 0.8,
        "best-agree": true,
      },
    ],
    1: [
      {
        tid: 3,
        "repful-for": "disagree",
        "n-success": 1,
        "n-trials": 1,
        "p-success": 1,
        "p-test": 0.04,
        repness: 0.6,
        "repness-test": 0.7,
      },
    ],
  },
  "group-aware-consensus": { 3: 0.82, 4: 0.41 },
  "base-clusters": [
    { id: 10, members: [101, 102] },
    { id: 11, members: [103] },
  ],
  "user-vote-counts": { 101: 2, 102: 2, 103: 2 },
});

function makeHandler(math: any = mathResult(), owner = 7) {
  const pgQueryP_readOnly = jest.fn(async (query: string, params: any[]) => {
    if (query.includes("from conversations c join zinvites")) {
      if (params[0] === "missing") return [];
      return [
        {
          zid: 42,
          owner,
          topic: "Assemblea sul centro storico",
          strict_moderation: true,
          participant_count: 12,
          zinvite: "conv123",
        },
      ];
    }
    if (query.includes("from comments c left join votes_latest_unique")) {
      return [
        { tid: 3, txt: "More cycle lanes.", agree: "8", disagree: "1", pass: "1" },
        { tid: 4, txt: "Later buses.", agree: "4", disagree: "4", pass: "2" },
      ];
    }
    if (query.includes("from votes_latest_unique where zid")) {
      return [{ total: "20", voters: "9", agree: "12", disagree: "5", pass: "3" }];
    }
    throw new Error("Unexpected query: " + query);
  });
  const getPca = jest.fn(async () => (math === null ? null : { asPOJO: math }));
  const handler = makeHandleGetCitizensResults({ pgQueryP_readOnly, getPca });
  return { handler, pgQueryP_readOnly, getPca };
}

describe("GET /api/v3/citizens/results/:conversation_id", () => {
  it("returns versioned aggregate results from the existing math and vote data", async () => {
    const { handler, pgQueryP_readOnly, getPca } = makeHandler();
    const res = fakeRes();
    await handler({ p: { uid: 7 }, params: { conversation_id: "conv123" } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.schema).toBe("citizens.polis-results/1");
    expect(res.body.conversation).toEqual({ id: "conv123", topic: "Assemblea sul centro storico" });
    expect(res.body.generated_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(res.body.calculation).toEqual({ status: "ready", math_tick: 12 });
    expect(res.body.participation).toEqual({ participants: 12, voters: 9, voters_in_analysis: 3 });
    expect(res.body.votes).toEqual({ total: 20, agree: 12, disagree: 5, pass: 3 });
    expect(res.body.statements).toEqual([
      { tid: 3, text: "More cycle lanes.", agree: 8, disagree: 1, pass: 1, group_informed_consensus: 0.82 },
      { tid: 4, text: "Later buses.", agree: 4, disagree: 4, pass: 2, group_informed_consensus: 0.41 },
    ]);
    expect(res.body.consensus.agree[0]).toEqual({
      tid: 3,
      text: "More cycle lanes.",
      n_success: 8,
      n_trials: 10,
      p_success: 0.8,
      p_test: 0.01,
    });
    expect(res.body.consensus.disagree[0].tid).toBe(4);
    expect(res.body.groups).toHaveLength(2);
    expect(res.body.groups[0].id).toBe(0);
    expect(res.body.groups[0].size).toBe(2);
    expect(res.body.groups[0].statements[0]).toEqual({
      tid: 3,
      agree: 2,
      disagree: 0,
      pass: 0,
      representative: null,
    });
    expect(res.body.groups[0].statements[1]).toEqual({
      tid: 4,
      agree: 0,
      disagree: 1,
      pass: 1,
      representative: {
        direction: "agree",
        n_success: 1,
        n_trials: 2,
        p_success: 0.5,
        p_test: 0.03,
        repness: 0.7,
        repness_test: 0.8,
        best_agree: true,
      },
    });
    expect(res.body.groups[1].statements[0].representative.direction).toBe("disagree");

    expect(pgQueryP_readOnly.mock.calls[1][1]).toEqual([42, 0]);
    expect(getPca).toHaveBeenCalledWith(42, -1);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain("base-clusters");
    expect(serialized).not.toContain("user-vote-counts");
    expect(serialized).not.toContain("101");
    expect(serialized).not.toMatch(/"pid"|"uid"|"xid"|"email"|"cookie"/i);
  });

  it.each([{}, { uid: null }])("refuses unauthenticated requests without reading results", async (p) => {
    const { handler, pgQueryP_readOnly, getPca } = makeHandler();
    const res = fakeRes();
    await handler({ p, params: { conversation_id: "conv123" } }, res);
    expect(res.statusCode).toBe(401);
    expect(res.body).toBe("polis_err_auth_token_not_supplied");
    expect(pgQueryP_readOnly).not.toHaveBeenCalled();
    expect(getPca).not.toHaveBeenCalled();
  });

  it("does not disclose another owner's conversation", async () => {
    const { handler, getPca } = makeHandler(mathResult(), 99);
    const res = fakeRes();
    await handler({ p: { uid: 7 }, params: { conversation_id: "conv123" } }, res);
    expect(res.statusCode).toBe(404);
    expect(res.body).toBe("polis_err_citizens_results_not_found");
    expect(getPca).not.toHaveBeenCalled();
  });

  it("returns the same 404 for an absent conversation", async () => {
    const { handler, getPca } = makeHandler();
    const res = fakeRes();
    await handler({ p: { uid: 7 }, params: { conversation_id: "missing" } }, res);
    expect(res.statusCode).toBe(404);
    expect(res.body).toBe("polis_err_citizens_results_not_found");
    expect(getPca).not.toHaveBeenCalled();
  });

  it.each([null, {}])("returns an explicit not-ready response for missing or empty math", async (math) => {
    const { handler } = makeHandler(math);
    const res = fakeRes();
    await handler({ p: { uid: 7 }, params: { conversation_id: "conv123" } }, res);
    expect(res.statusCode).toBe(202);
    expect(res.body.schema).toBe("citizens.polis-results/1");
    expect(res.body.calculation).toEqual({ status: "not_ready", math_tick: null });
    expect(res.body.statements).toHaveLength(2);
    expect(res.body.statements[0]).toEqual({
      tid: 3,
      text: "More cycle lanes.",
      agree: 8,
      disagree: 1,
      pass: 1,
      group_informed_consensus: null,
    });
    expect(res.body.groups).toEqual([]);
    expect(res.body.consensus).toEqual({ agree: [], disagree: [] });
    expect(res.body.participation.voters_in_analysis).toBe(0);
  });

  it("is repeatable when the underlying data is unchanged", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-03T10:00:00.000Z"));
    try {
      const { handler } = makeHandler();
      const first = fakeRes();
      const second = fakeRes();
      await handler({ p: { uid: 7 }, params: { conversation_id: "conv123" } }, first);
      await handler({ p: { uid: 7 }, params: { conversation_id: "conv123" } }, second);
      expect(second.statusCode).toBe(first.statusCode);
      expect(second.body).toEqual(first.body);
    } finally {
      jest.useRealTimers();
    }
  });
});
