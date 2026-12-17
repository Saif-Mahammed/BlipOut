import { beforeEach, describe, expect, jest, test } from "@jest/globals";

const mockQuery = jest.fn();
const mockWithTransaction = jest.fn();
const mockRefundCustomerAndReversePayout = jest.fn();
const mockGetConfigBoolean = jest.fn();
const mockGetConfigNumber = jest.fn();
const mockSendNotification = jest.fn();
const mockNotifyOrderStatus = jest.fn();

jest.unstable_mockModule("../db/pool.js", () => ({
  query: mockQuery,
  verifyDatabaseConnection: jest.fn(),
}));

jest.unstable_mockModule("../db/transaction.js", () => ({
  withTransaction: mockWithTransaction,
}));

jest.unstable_mockModule("./order-service.js", () => ({
  refundCustomerAndReversePayout: mockRefundCustomerAndReversePayout,
  calculateRefundableOrderAmount: jest.fn(),
}));

jest.unstable_mockModule("./platform-config-service.js", () => ({
  getConfigBoolean: mockGetConfigBoolean,
  getConfigNumber: mockGetConfigNumber,
}));

jest.unstable_mockModule("./notification-service.js", () => ({
  sendNotification: mockSendNotification,
  notifyOrderStatus: mockNotifyOrderStatus,
}));

const { runAutoRefundUndeliveredOrdersOnce } = await import("./background-job-service.js");

beforeEach(() => {
  jest.clearAllMocks();
});

describe("runAutoRefundUndeliveredOrdersOnce", () => {
  test("skips when auto_refund_undelivered_orders_enabled is false", async () => {
    mockGetConfigBoolean.mockResolvedValueOnce(false);

    const result = await runAutoRefundUndeliveredOrdersOnce();

    expect(result).toEqual({ processed: 0, skipped: "disabled" });
    expect(mockQuery).not.toHaveBeenCalled();
  });

  test("refunds and cancels paid delivery orders undelivered for 120+ minutes", async () => {
    mockGetConfigBoolean.mockResolvedValueOnce(true);
    mockGetConfigNumber.mockResolvedValueOnce(120);
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "ord_123" }] });

    const orderRow = {
      id: "ord_123",
      order_number: "BO-123",
      user_id: "cust_1",
      store_id: "store_1",
      owner_user_id: "vendor_1",
      payment_status: "paid",
      status: "out_for_delivery",
      protection_state: "OUT_FOR_DELIVERY",
    };

    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rowCount: 1, rows: [orderRow] })
        .mockResolvedValueOnce({ rows: [{ ...orderRow, status: "cancelled", payment_status: "refunded" }] })
        .mockResolvedValueOnce({ rowCount: 1 }),
    };

    mockWithTransaction.mockImplementationOnce(async (fn) => fn(client));
    mockRefundCustomerAndReversePayout.mockResolvedValueOnce({ refundedAmount: 250 });
    mockNotifyOrderStatus.mockResolvedValueOnce(undefined);
    mockSendNotification.mockResolvedValueOnce(undefined);

    const result = await runAutoRefundUndeliveredOrdersOnce();

    expect(result).toEqual({ processed: 1, timeoutMinutes: 120 });
    expect(mockRefundCustomerAndReversePayout).toHaveBeenCalledWith(
      client,
      orderRow,
      "Automatic refund because the order was not delivered within 120 minutes",
      "auto_refund_undelivered_ord_123",
      { reverseAllTransfers: true, fullRefund: true },
    );
    expect(client.query).toHaveBeenCalledTimes(3);
    expect(mockNotifyOrderStatus).toHaveBeenCalledWith({
      order: expect.objectContaining({ id: "ord_123", status: "cancelled" }),
      customerId: "cust_1",
      status: "cancelled",
    });
    expect(mockSendNotification).toHaveBeenCalledWith(
      "VENDOR",
      "vendor_1",
      expect.objectContaining({ type: "order_auto_refunded_undelivered" }),
    );
  });
});
