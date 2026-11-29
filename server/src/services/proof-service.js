import path from "path";
import {
  APP_SETTINGS,
  FEATURE_FLAGS,
  PROOF_TYPES,
} from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { AppError, assertCondition } from "../utils/app-error.js";

function publicFileUrl(filename) {
  return `/uploads/order-proofs/${filename}`;
}

export async function addOrderProof(client, { actor, orderId, proofType, file, note }) {
  if (!file) {
    throw new AppError("A proof image is required.", 422, "PROOF_FILE_REQUIRED");
  }

  const result = await client.query(
    `
      insert into order_proofs (
        order_id,
        proof_type,
        uploaded_by_user_id,
        delivery_partner_id,
        file_url,
        mime_type,
        captured_at,
        note,
        metadata_json
      )
      values ($1, $2, $3, $4, $5, $6, now(), $7, $8::jsonb)
      returning *
    `,
    [
      orderId,
      proofType,
      actor.profile.id,
      null,
      publicFileUrl(path.basename(file.path)),
      file.mimetype,
      note ?? null,
      JSON.stringify({
        originalName: file.originalname,
        size: file.size,
      }),
    ]
  );

  if (proofType === PROOF_TYPES.PICKUP) {
    await client.query(
      `update orders
       set pickup_photo_url = coalesce(pickup_photo_url, $2),
           pickup_proof_url = coalesce(pickup_proof_url, $2),
           pickup_photo_at = coalesce(pickup_photo_at, now()),
           pickup_proof_uploaded_at = coalesce(pickup_proof_uploaded_at, now()),
           updated_at = now()
       where id = $1`,
      [orderId, publicFileUrl(path.basename(file.path))],
    );
  } else if (proofType === PROOF_TYPES.HANDOVER) {
    await client.query(
      `update orders
       set dropoff_photo_url = coalesce(dropoff_photo_url, $2),
           delivery_proof_url = coalesce(delivery_proof_url, $2),
           dropoff_photo_at = coalesce(dropoff_photo_at, now()),
           delivery_proof_uploaded_at = coalesce(delivery_proof_uploaded_at, now()),
           updated_at = now()
       where id = $1`,
      [orderId, publicFileUrl(path.basename(file.path))],
    );
  }

  return result.rows[0];
}

export async function validateDeliveryCompletion(client, orderId, { storeOwnerWorkflow = false } = {}) {
  const businessConfig = await loadBusinessConfig(client);

  if (!businessConfig.featureFlags[FEATURE_FLAGS.DELIVERY_PROOF_ENFORCED]) {
    return true;
  }

  const proofs = await client.query(
    `
      select proof_type
      from order_proofs
      where order_id = $1
    `,
    [orderId]
  );

  const proofSet = new Set(proofs.rows.map((row) => row.proof_type));

  if (!storeOwnerWorkflow && businessConfig.appSettings[APP_SETTINGS.REQUIRE_PICKUP_PROOF]) {
    assertCondition(
      proofSet.has(PROOF_TYPES.PICKUP),
      "Pickup proof is required before completing this order.",
      409,
      "PICKUP_PROOF_REQUIRED"
    );
  }

  if (!storeOwnerWorkflow && businessConfig.appSettings[APP_SETTINGS.REQUIRE_PACKAGE_PROOF]) {
    assertCondition(
      proofSet.has(PROOF_TYPES.PACKAGE),
      "Package proof is required before completing this order.",
      409,
      "PACKAGE_PROOF_REQUIRED"
    );
  }

  if (businessConfig.appSettings[APP_SETTINGS.REQUIRE_HANDOVER_PROOF]) {
    assertCondition(
      proofSet.has(PROOF_TYPES.HANDOVER),
      "Handover proof is required before completing this order.",
      409,
      "HANDOVER_PROOF_REQUIRED"
    );
  }

  return true;
}
