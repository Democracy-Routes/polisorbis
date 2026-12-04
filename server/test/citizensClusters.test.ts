// SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
// SPDX-License-Identifier: AGPL-3.0-or-later

import { makeHandleGetCitizensClusters } from "../src/routes/citizensClusters";

function fakeRes() {
  const res: any = { statusCode: 200, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  res.writeHead = (code: number) => { res.statusCode = code; return res; };
  res.end = (body: any) => { res.body = body; return res; };
  return res;
}

function harness(options: { owner?: number; missing?: boolean; math?: any; mapping?: any } = {}) {
  const math = options.math === undefined ? {
    math_tick: 7,
    "group-clusters": [{ id: 0, members: [10] }, { id: 1, members: [11] }],
    "base-clusters": { id: [10, 11] },
    // Deliberately sensitive raw math must never be copied to the response.
    "votes-base": { 3: { A: [1, 0] } },
  } : options.math;
  const mapping = options.mapping === undefined ? { bidToPid: [[101, 102], [103]] } : options.mapping;
  const handler = makeHandleGetCitizensClusters({
    pgQueryP_readOnly: async () => options.missing ? [] : [{
      zid: 42, owner: options.owner ?? 7, context: "citizens:cycle:cycle-1", zinvite: "conv1",
    }],
    getPca: async () => math === null ? null : { asPOJO: math },
    getBidIndexToPidMapping: async () => mapping,
    getXids: async () => [
      { pid: 103, xid: "xid-three" },
      { pid: 101, xid: "xid-one" },
      { pid: 104, xid: "xid-ungrouped" },
    ],
  });
  return { handler };
}

describe("GET /api/v3/citizens/clusters/:conversation_id", () => {
  it("returns only cycle identity and xid/group assignments from existing math", async () => {
    const { handler } = harness();
    const res = fakeRes();
    await handler({ p: { uid: 7 }, params: { conversation_id: "conv1" } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      schema: "citizens.polis-clusters/1",
      conversation_id: "conv1",
      cycle_id: "cycle-1",
      calculation: { status: "ready", math_tick: 7 },
      assignments: [
        { xid: "xid-one", group_id: 0 },
        { xid: "xid-three", group_id: 1 },
      ],
      ungrouped: ["xid-ungrouped"],
    });
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain("votes");
    expect(serialized).not.toContain("101");
    expect(serialized).not.toMatch(/email|cookie|profile|name/i);
  });

  it.each([null, {}, { "group-clusters": [] }])("returns 202 when math is absent or incomplete", async (math) => {
    const { handler } = harness({ math });
    const res = fakeRes();
    await handler({ p: { uid: 7 }, params: { conversation_id: "conv1" } }, res);
    expect(res.statusCode).toBe(202);
    expect(res.body.calculation).toEqual({ status: "not_ready", math_tick: null });
    expect(res.body.assignments).toEqual([]);
    expect(res.body.ungrouped).toEqual([]);
  });

  it("returns 202 while the bid/pid mapping is unavailable", async () => {
    const { handler } = harness({ mapping: new Error("not stored") });
    const res = fakeRes();
    await handler({ p: { uid: 7 }, params: { conversation_id: "conv1" } }, res);
    expect(res.statusCode).toBe(202);
  });

  it("requires authentication", async () => {
    const { handler } = harness();
    const res = fakeRes();
    await handler({ p: {}, params: { conversation_id: "conv1" } }, res);
    expect(res.statusCode).toBe(401);
  });

  it("uses the same 404 for wrong-owner and missing conversations", async () => {
    for (const options of [{ owner: 99 }, { missing: true }]) {
      const { handler } = harness(options);
      const res = fakeRes();
      await handler({ p: { uid: 7 }, params: { conversation_id: "conv1" } }, res);
      expect(res.statusCode).toBe(404);
      expect(res.body).toBe("polis_err_citizens_clusters_not_found");
    }
  });
});
