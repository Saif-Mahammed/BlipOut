import { expect, test } from "@jest/globals";
import {
  requireStoreRouteAccount,
  updateStorePayoutSetup,
} from "./vendor-payout-service.js";

function createClient(rowsByQuery = {}) {
  return {
    async query(sql, params = []) {
      if (sql.includes("select * from stores")) {
        return {
          rowCount: 1,
          rows: [
            {
              id: params[0],
              owner_user_id: "owner_1",
              payout_setup_status: "missing",
            },
          ],
        };
      }
      if (sql.includes("update stores")) {
        return {
          rowCount: 1,
          rows: [
            {
              razorpay_route_account_id: params[1],
              payout_setup_status: params[2],
              payout_account_name: params[3],
              payout_upi_id: params[4],
              payout_bank_account_last4: params[5],
              payout_ifsc_last4: params[6],
            },
          ],
        };
      }
      if (sql.includes("select id, owner_user_id")) {
        const rows = rowsByQuery.routeAccountRows || [];
        return { rowCount: rows.length, rows };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
}

test("updateStorePayoutSetup marks valid linked account setup active", async () => {
  const result = await updateStorePayoutSetup(createClient(), {
    actor: { profile: { id: "owner_1", default_role: "store_owner" } },
    storeId: "store_1",
    input: {
      razorpayRouteAccountId: "acc_UNIT123",
      payoutAccountName: "Unit Seller",
      payoutUpiId: "seller@upi",
      bankAccountNumber: "1234567890",
      ifsc: "TEST0001234",
    },
  });

  expect(result.payoutSetupStatus).toBe("active");
  expect(result.razorpayRouteAccountId).toBe("acc_UNIT123");
  expect(result.payoutBankAccountLast4).toBe("7890");
});

test("requireStoreRouteAccount blocks checkout when seller setup is missing", async () => {
  await expect(
    requireStoreRouteAccount(
      createClient({
        routeAccountRows: [
          {
            id: "store_1",
            owner_user_id: "owner_1",
            business_name: "Unit Store",
            payout_setup_status: "missing",
            razorpay_route_account_id: null,
          },
        ],
      }),
      "store_1",
    ),
  ).rejects.toMatchObject({
    code: "SELLER_PAYOUT_SETUP_REQUIRED",
    statusCode: 409,
  });
});
