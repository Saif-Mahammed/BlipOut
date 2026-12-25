import { beforeEach, expect, jest, test } from "@jest/globals";
const query = jest.fn();
jest.unstable_mockModule("../db/pool.js", () => ({ query, getPool: jest.fn() }));
const { default: router } = await import("./store-routes.js");
beforeEach(() => { query.mockReset(); });
async function send({ owner = false, messageType = "text", eligible = false } = {}) {
  query.mockResolvedValueOnce({ rows: [{ id: "store", owner_user_id: "owner" }] })
    .mockResolvedValueOnce({ rows: eligible ? [{ id: "active-order" }] : [] })
    .mockResolvedValueOnce({ rows: [{ id: "signal" }] });
  const path = owner ? "/:storeId/owner-messages/:customerUserId" : "/:storeId/messages";
  const route = router.stack.find((l) => l.route?.path === path && l.route.methods.post).route;
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  const next = jest.fn();
  await route.stack.at(-1).handle({ params: { storeId: "store", customerUserId: "customer" }, auth: { profile: { id: owner ? "owner" : "customer", default_role: owner ? "store_owner" : "customer" } }, body: { messageType, messageText: "Must not bypass the order requirement", payload: { message: "Must not be delivered" } } }, res, next);
  return { res, next };
}
test("a nonempty customer message is rejected without an active order", async () => {
  const { next } = await send();
  expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: "STORE_ORDER_REQUIRED" });
  expect(query).toHaveBeenCalledTimes(2);
});
test.each([false, true])("cleanup without an active order creates no message (owner=%s)", async (owner) => {
  const { res, next } = await send({ owner, messageType: "call_end" });
  expect(next).not.toHaveBeenCalled();
  expect(res.json).toHaveBeenCalledWith({ success: true, data: null });
  expect(query).toHaveBeenCalledTimes(2);
});
test("cleanup for an active order cannot carry chat text or attachments", async () => {
  await send({ messageType: "call_end", eligible: true });
  expect(query.mock.calls[2][1]).toEqual(["store", "customer", "call_end", null, "{}"]);
});
