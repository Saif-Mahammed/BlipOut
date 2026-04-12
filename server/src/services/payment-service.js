import { PAYMENT_STATUS } from "../config/constants.js";

export async function createPaymentRecord(client, payload) {
  const result = await client.query(
    `
      insert into payments (
        order_id,
        user_id,
        store_id,
        payment_purpose,
        gateway_provider,
        gateway_txn_id,
        amount,
        tax_amount,
        total_amount,
        currency,
        status,
        paid_at,
        reference_type,
        reference_id,
        metadata_json
      )
      values (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12,
        $13, $14, $15::jsonb
      )
      returning *
    `,
    [
      payload.orderId ?? null,
      payload.userId,
      payload.storeId ?? null,
      payload.paymentPurpose,
      payload.gatewayProvider ?? null,
      payload.gatewayTxnId ?? null,
      payload.amount,
      payload.taxAmount ?? 0,
      payload.totalAmount,
      payload.currency ?? "INR",
      payload.status ?? PAYMENT_STATUS.PENDING,
      payload.paidAt ?? null,
      payload.referenceType ?? null,
      payload.referenceId ?? null,
      JSON.stringify(payload.metadataJson ?? {}),
    ]
  );

  return result.rows[0];
}
