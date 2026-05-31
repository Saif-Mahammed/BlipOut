import { ROLES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";

function normalizeOptionalText(value) {
  const text = String(value || "").trim();
  return text || null;
}

function maskLast4(value) {
  const text = String(value || "").replace(/\s+/g, "");
  return text ? text.slice(-4) : null;
}

function normalizeRouteAccountId(value) {
  const accountId = normalizeOptionalText(value);
  if (!accountId) return null;
  if (!/^acc_[A-Za-z0-9]+$/.test(accountId)) {
    throw new AppError(
      "Enter a valid Razorpay linked account id.",
      400,
      "RAZORPAY_ROUTE_ACCOUNT_INVALID",
    );
  }
  return accountId;
}

function derivePayoutStatus(routeAccountId) {
  return routeAccountId ? "active" : "missing";
}

function buildPayoutResponse(row) {
  return {
    razorpayRouteAccountId: row.razorpay_route_account_id || null,
    payoutSetupStatus: row.payout_setup_status || "missing",
    payoutAccountName: row.payout_account_name || null,
    payoutUpiId: row.payout_upi_id || null,
    payoutBankAccountLast4: row.payout_bank_account_last4 || null,
    payoutIfscLast4: row.payout_ifsc_last4 || null,
    payoutSetupUpdatedAt: row.payout_setup_updated_at || null,
    payoutSetupCompletedAt: row.payout_setup_completed_at || null,
  };
}

async function loadStoreForOwner(client, { actor, storeId }) {
  const result = await client.query(
    "select * from stores where id = $1 and deleted_at is null",
    [storeId],
  );

  if (!result.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const store = result.rows[0];
  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(store.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError("You do not have access to this store.", 403, "STORE_FORBIDDEN");
  }

  return store;
}

export async function getStorePayoutSetup(client, { actor, storeId }) {
  const store = await loadStoreForOwner(client, { actor, storeId });
  return buildPayoutResponse(store);
}

export async function updateStorePayoutSetup(client, { actor, storeId, input }) {
  await loadStoreForOwner(client, { actor, storeId });
  const routeAccountId = normalizeRouteAccountId(input.razorpayRouteAccountId);
  const status = derivePayoutStatus(routeAccountId);
  const result = await client.query(
    `
      update stores
      set
        razorpay_route_account_id = $2,
        payout_setup_status = $3,
        payout_account_name = $4,
        payout_upi_id = $5,
        payout_bank_account_last4 = $6,
        payout_ifsc_last4 = $7,
        payout_setup_updated_at = now(),
        payout_setup_completed_at = case when $3 = 'active' then coalesce(payout_setup_completed_at, now()) else null end,
        payout_metadata_json = jsonb_strip_nulls(jsonb_build_object(
          'source', 'owner_dashboard',
          'hasBankAccount', $8::boolean,
          'hasIfsc', $9::boolean
        )),
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      storeId,
      routeAccountId,
      status,
      normalizeOptionalText(input.payoutAccountName),
      normalizeOptionalText(input.payoutUpiId),
      maskLast4(input.bankAccountNumber),
      maskLast4(input.ifsc),
      Boolean(normalizeOptionalText(input.bankAccountNumber)),
      Boolean(normalizeOptionalText(input.ifsc)),
    ],
  );

  return buildPayoutResponse(result.rows[0]);
}

export async function getThelaPayoutSetup(client, { actor }) {
  const result = await client.query("select * from profiles where id = $1", [actor.profile.id]);
  return buildPayoutResponse(result.rows[0] || {});
}

export async function updateThelaPayoutSetup(client, { actor, input }) {
  const routeAccountId = normalizeRouteAccountId(input.razorpayRouteAccountId);
  const status = derivePayoutStatus(routeAccountId);
  const result = await client.query(
    `
      update profiles
      set
        razorpay_route_account_id = $2,
        payout_setup_status = $3,
        payout_account_name = $4,
        payout_upi_id = $5,
        payout_bank_account_last4 = $6,
        payout_ifsc_last4 = $7,
        payout_setup_updated_at = now(),
        payout_setup_completed_at = case when $3 = 'active' then coalesce(payout_setup_completed_at, now()) else null end,
        payout_metadata_json = jsonb_strip_nulls(jsonb_build_object(
          'source', 'thela_dashboard',
          'hasBankAccount', $8::boolean,
          'hasIfsc', $9::boolean
        ))
      where id = $1
      returning *
    `,
    [
      actor.profile.id,
      routeAccountId,
      status,
      normalizeOptionalText(input.payoutAccountName),
      normalizeOptionalText(input.payoutUpiId),
      maskLast4(input.bankAccountNumber),
      maskLast4(input.ifsc),
      Boolean(normalizeOptionalText(input.bankAccountNumber)),
      Boolean(normalizeOptionalText(input.ifsc)),
    ],
  );

  return buildPayoutResponse(result.rows[0]);
}

export async function requireStoreRouteAccount(client, storeId) {
  const result = await client.query(
    `
      select id, owner_user_id, business_name, razorpay_route_account_id, payout_setup_status
      from stores
      where id = $1
        and deleted_at is null
      limit 1
    `,
    [storeId],
  );

  if (!result.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const store = result.rows[0];
  if (store.payout_setup_status !== "active" || !store.razorpay_route_account_id) {
    throw new AppError(
      "This seller has not completed Razorpay payout setup yet.",
      409,
      "SELLER_PAYOUT_SETUP_REQUIRED",
    );
  }

  return store;
}
