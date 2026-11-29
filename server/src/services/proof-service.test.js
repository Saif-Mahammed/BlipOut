import { expect, test } from "@jest/globals";
import { PROOF_TYPES } from "../config/constants.js";
import { addOrderProof } from "./proof-service.js";

function createProofClient() {
  const queries = [];
  return {
    queries,
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes("insert into order_proofs")) {
        return { rows: [{ id: "proof_1", proof_type: params[1] }] };
      }
      return { rows: [], rowCount: 1 };
    },
  };
}

const proofInput = {
  actor: { profile: { id: "owner_1", default_role: "store_owner" } },
  orderId: "order_1",
  file: { path: "/uploads/order-proofs/picture.webp", mimetype: "image/webp", originalname: "picture.webp", size: 128 },
};

test("pickup proof uploads populate order pickup proof fields", async () => {
  const client = createProofClient();

  const result = await addOrderProof(client, { ...proofInput, proofType: PROOF_TYPES.PICKUP });

  expect(result.proof_type).toBe(PROOF_TYPES.PICKUP);
  expect(client.queries[1].sql).toContain("pickup_proof_url = coalesce(pickup_proof_url, $2)");
  expect(client.queries[1].params).toEqual(["order_1", "/uploads/order-proofs/picture.webp"]);
});

test("handover proof uploads populate order delivery proof fields", async () => {
  const client = createProofClient();

  const result = await addOrderProof(client, { ...proofInput, proofType: PROOF_TYPES.HANDOVER });

  expect(result.proof_type).toBe(PROOF_TYPES.HANDOVER);
  expect(client.queries[1].sql).toContain("delivery_proof_url = coalesce(delivery_proof_url, $2)");
  expect(client.queries[1].params).toEqual(["order_1", "/uploads/order-proofs/picture.webp"]);
});
