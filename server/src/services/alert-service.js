import { FEATURE_FLAGS } from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { AppError } from "../utils/app-error.js";
import { sendTelegramMessage } from "./telegram-service.js";

export async function sendOperationsAlert(message, options) {
  return sendTelegramMessage(message, options);
}

export async function createBackInStockAlert(client, { actor, input }) {
  const config = await loadBusinessConfig(client);
  if (!config.featureFlags[FEATURE_FLAGS.NOTIFY_ME_ENABLED]) {
    throw new AppError("Notify me alerts are not enabled.", 409, "NOTIFY_ME_DISABLED");
  }
  const { rows } = await client.query(
    `
      insert into back_in_stock_alerts (user_id, product_id, store_id, alert_type)
      values ($1,$2,$3,$4)
      returning *
    `,
    [
      actor.profile.id,
      input.productId || null,
      input.storeId || null,
      input.alertType || "back_in_stock",
    ],
  );
  return rows[0];
}
