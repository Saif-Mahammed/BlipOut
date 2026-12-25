import { beforeEach, expect, jest, test } from "@jest/globals";

const query = jest.fn();
const notify = jest.fn();
jest.unstable_mockModule("../db/pool.js", () => ({ query }));
jest.unstable_mockModule("../services/notification-service.js", () => ({ sendNotification: notify }));
jest.unstable_mockModule("../services/moderation-service.js", () => ({
  alertTelegramModeration: jest.fn(),
  getCallModerationConfig: async () => ({}),
  moderateMessageText: () => ({ status: "clear", note: null }),
}));
const { default: router } = await import("./calls-routes.js");
const customerId = "10000000-0000-0000-0000-000000000001";
const storeId = "30000000-0000-0000-0000-000000000001";
const ownerId = "20000000-0000-0000-0000-000000000001";
const inquiryId = "40000000-0000-0000-0000-000000000001";

async function request(path, { role = "customer", body = {}, params = {} } = {}) {
  const route = router.stack.find((layer) => layer.route?.path === path && layer.route.methods.post).route;
  const next = jest.fn();
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  await route.stack[0].handle({ auth: { profile: { id: role === "customer" ? customerId : ownerId, default_role: role } }, body, params }, res, next);
  return { error: next.mock.calls[0]?.[0], res };
}

beforeEach(() => { query.mockReset(); notify.mockReset(); });

test("legacy Aria Relay refuses unordered customer messages before insert or notification", async () => {
  query.mockResolvedValueOnce({ rows: [{ id: storeId, owner_user_id: ownerId }] }).mockResolvedValueOnce({ rows: [] });
  const { error } = await request("/inquiries", { body: { storeId, question: "Is this available?" } });
  expect(error).toMatchObject({ statusCode: 403, code: "STORE_ORDER_REQUIRED" });
  expect(query).toHaveBeenCalledTimes(2);
  expect(notify).not.toHaveBeenCalled();
});

test("legacy Aria Relay refuses replies to old inquiries without an eligible customer order", async () => {
  query.mockResolvedValueOnce({ rows: [{ id: inquiryId, customer_user_id: customerId, store_id: storeId }] }).mockResolvedValueOnce({ rows: [] });
  const { error } = await request("/inquiries/:id/reply", { role: "store_owner", params: { id: inquiryId }, body: { reply: "Available" } });
  expect(error).toMatchObject({ statusCode: 403, code: "STORE_ORDER_REQUIRED" });
  expect(query).toHaveBeenCalledTimes(2);
  expect(notify).not.toHaveBeenCalled();
});

test("legacy Aria Relay still accepts eligible customer inquiries", async () => {
  query.mockResolvedValueOnce({ rows: [{ id: storeId, owner_user_id: ownerId }] })
    .mockResolvedValueOnce({ rows: [{ id: "order-id" }] })
    .mockResolvedValueOnce({ rows: [{ id: inquiryId }] });
  notify.mockResolvedValue(undefined);
  const { error, res } = await request("/inquiries", { body: { storeId, question: "Is this available?" } });
  expect(error).toBeUndefined();
  expect(res.status).toHaveBeenCalledWith(201);
  expect(notify).toHaveBeenCalledTimes(1);
});

test("store-specific dialing checks the exact store and stops before call creation", async () => {
  query.mockResolvedValueOnce({ rows: [{ id: ownerId, default_role: "store_owner" }] }).mockResolvedValueOnce({ rows: [] });
  const { error } = await request("/dial", { body: { storeId, offer: { sdp: "test-offer" } } });
  expect(error).toMatchObject({ statusCode: 403, code: "CALL_NOT_ALLOWED" });
  expect(query.mock.calls[1][1]).toEqual([customerId, storeId, ownerId]);
  expect(query).toHaveBeenCalledTimes(2);
  expect(notify).not.toHaveBeenCalled();
});
