import { FEATURE_FLAGS } from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { AppError } from "../utils/app-error.js";

async function assertFlag(client, key, code) {
  const config = await loadBusinessConfig(client);
  if (!config.featureFlags[key]) {
    throw new AppError("This feature is not enabled.", 409, code);
  }
}

export async function getLoyaltyAccount(client, { actor }) {
  await assertFlag(client, FEATURE_FLAGS.LOYALTY_COINS_ENABLED, "LOYALTY_DISABLED");
  const { rows } = await client.query(
    `
      insert into loyalty_accounts (user_id)
      values ($1)
      on conflict (user_id) do update set updated_at = loyalty_accounts.updated_at
      returning *
    `,
    [actor.profile.id],
  );
  return rows[0];
}

export async function getOrCreateReferralCode(client, { actor }) {
  await assertFlag(client, FEATURE_FLAGS.REFERRALS_ENABLED, "REFERRALS_DISABLED");
  const existing = await client.query(
    "select * from referral_codes where user_id = $1 order by created_at desc limit 1",
    [actor.profile.id],
  );
  if (existing.rowCount) return existing.rows[0];

  const seed = String(actor.profile.id).replace(/-/g, "").slice(0, 8).toUpperCase();
  const { rows } = await client.query(
    `
      insert into referral_codes (user_id, code)
      values ($1, $2)
      on conflict (code) do update set code = referral_codes.code
      returning *
    `,
    [actor.profile.id, `BLIP${seed}`],
  );
  return rows[0];
}
