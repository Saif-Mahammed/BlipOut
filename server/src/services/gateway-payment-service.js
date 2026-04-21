import { PAYMENT_PURPOSE, PAYMENT_STATUS } from "../config/constants.js";
import { createPaymentRecord } from "./payment-service.js";

export async function getPaymentByGatewayTxnId(
  client,
  gatewayProvider,
  gatewayTxnId,
) {
  const result = await client.query(
    `
      select *
      from payments
      where gateway_provider = $1
        and gateway_txn_id = $2
      limit 1
    `,
    [gatewayProvider, gatewayTxnId],
  );

  return result.rows[0] ?? null;
}

export async function recordWalletGatewayPayment(
  client,
  {
    userId,
    amount,
    gatewayProvider,
    gatewayTxnId,
    metadataJson,
  },
) {
  return createPaymentRecord(client, {
    userId,
    paymentPurpose: PAYMENT_PURPOSE.WALLET_TOPUP,
    gatewayProvider,
    gatewayTxnId,
    amount,
    taxAmount: 0,
    totalAmount: amount,
    status: PAYMENT_STATUS.PAID,
    paidAt: new Date(),
    referenceType: "wallet",
    metadataJson,
  });
}
