// SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
// SPDX-License-Identifier: AGPL-3.0-only

import { makeHandleGetCitizensPing } from "../src/routes/citizensPing";

function fakeRes() {
  const res: any = { statusCode: 200, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  res.send = (body: any) => { res.body = body; return res; };
  res.write = (body: any) => { res.body = body; return res; };
  res.writeHead = (code: number) => { res.statusCode = code; return res; };
  res.end = () => res;
  return res;
}

describe("GET /api/v3/citizens/ping", () => {
  it("answers the key's owner and the instance", async () => {
    const handler = makeHandleGetCitizensPing({
      pgQueryP: async (q, params) => (params[0] === 7 ? [{ email: "ops@example.org" }] : []),
      getServerNameWithProtocol: () => "https://polis.example.org",
    });
    const res = fakeRes();
    await handler({ p: { uid: 7 } }, res);
    expect(res.body).toEqual({ ok: true, owner_email: "ops@example.org", instance: "https://polis.example.org" });
  });

  it("refuses without a key", async () => {
    const handler = makeHandleGetCitizensPing({
      pgQueryP: async () => [],
      getServerNameWithProtocol: () => "x",
    });
    const res = fakeRes();
    await handler({ p: {} }, res);
    expect(res.statusCode).toBe(401);
  });
});
