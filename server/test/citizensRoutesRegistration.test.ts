// SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
// SPDX-License-Identifier: AGPL-3.0-or-later

import express from "express";

jest.mock("../src/db/pg-query", () => {
  const queryP = jest.fn().mockResolvedValue([]);
  return {
    __esModule: true,
    default: {
      query: jest.fn(),
      query_readOnly: jest.fn(),
      queryP,
      queryP_metered: queryP,
      queryP_metered_readOnly: queryP,
      queryP_readOnly: queryP,
      queryP_readOnly_wRetryIfEmpty: queryP,
    },
  };
});
process.env.DATABASE_URL ||= "postgresql://polis:polis@127.0.0.1:5432/polis_test";
const listenSpy = jest.spyOn(express.application, "listen").mockReturnValue({} as any);
const app = require("../app").default;

describe("Citizens route registration", () => {
  beforeAll(async () => {
    await new Promise((resolve) => setImmediate(resolve));
  });

  afterAll(() => {
    listenSpy.mockRestore();
  });

  it.each([
    {
      path: "/api/v3/citizens/results/:conversation_id",
      handlerName: "handle_GET_citizens_results",
    },
    {
      path: "/api/v3/citizens/clusters/:conversation_id",
      handlerName: "handle_GET_citizens_clusters",
    },
  ])("registers a defined, authenticated handler for $path", async ({ path, handlerName }) => {
    const route = app.routes.get.find((candidate: any) => candidate.path === path);
    expect(route).toBeDefined();
    expect(route.callbacks).toHaveLength(2);

    const [authenticate, handler] = route.callbacks;
    expect(typeof authenticate).toBe("function");
    expect(typeof handler).toBe("function");
    expect(handler.name).toBe(handlerName);

    const req = { body: {}, headers: {}, query: {}, cookies: {} };
    const res = {
      statusCode: 200,
      status(code: number) {
        res.statusCode = code;
        return res;
      },
    };
    await new Promise<void>((resolve, reject) => {
      authenticate(req, res, (err: any) => {
        try {
          expect(err).toBe("polis_err_auth_token_not_supplied");
          expect(res.statusCode).toBe(401);
          resolve();
        } catch (error) {
          reject(error);
        }
      });
    });
  });
});
