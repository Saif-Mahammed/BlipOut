import { beforeEach, expect, jest, test } from "@jest/globals";

const query = jest.fn();
jest.unstable_mockModule("../db/pool.js", () => ({ query, getPool: jest.fn() }));
const { default: router } = await import("./thela-routes.js");
beforeEach(() => { query.mockReset(); });

test("street-cart messaging cannot be used to send to a store-owner account", async () => {
  query.mockResolvedValue({ rows: [], rowCount: 0 });
  const route = router.stack.find((layer) => layer.route?.path === "/:thelaUserId/messages" && layer.route.methods.post).route;
  const next = jest.fn();
  await route.stack.at(-1).handle({ params: { thelaUserId: "store-owner-id" }, auth: { profile: { id: "customer-id" } }, body: { messageText: "Must not be persisted" } }, {}, next);
  expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: "THELA_CHAT_TARGET_INVALID" });
  expect(query).toHaveBeenCalledTimes(1);
  expect(query.mock.calls[0][1]).toEqual(["store-owner-id", "thela_vendor"]);
});

test("street-cart thread reads also reject non-cart recipients", async () => {
  query.mockResolvedValue({ rows: [], rowCount: 0 });
  const route = router.stack.find((layer) => layer.route?.path === "/:thelaUserId/messages" && layer.route.methods.get).route;
  const next = jest.fn();
  await route.stack.at(-1).handle({ params: { thelaUserId: "store-owner-id" }, auth: { profile: { id: "customer-id" } } }, {}, next);
  expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: "THELA_CHAT_TARGET_INVALID" });
  expect(query).toHaveBeenCalledTimes(1);
});
