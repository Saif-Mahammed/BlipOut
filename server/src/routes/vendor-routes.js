import express, { Router } from "express";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { requireRole } from "../middleware/require-role.js";
import { vendorPhotoUpload } from "../middleware/upload.js";
import { ROLES } from "../config/constants.js";
import { asyncHandler } from "../utils/async-handler.js";
import { scanProduct, getRemainingScans } from "../services/ai-scan-service.js";
import { createProduct } from "../services/product-service.js";

const router = Router();

router.use("/ai-scan", express.json({ limit: "15mb" }));

router.post(
  "/ai-scan/product",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR),
  asyncHandler(async (req, res) => {
    const { image_base64: imageBase64, mime_type: mimeType } = req.body || {};
    if (!imageBase64 || !mimeType) {
      return res.status(400).json({ success: false, error: "image_base64 and mime_type required" });
    }
    const data = await scanProduct({ actor: req.auth, imageBase64, mimeType, storeId: req.body.storeId });
    res.json({ success: true, data });
  }),
);

router.post(
  "/ai-scan/product/register",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR),
  asyncHandler(async (req, res) => {
    const { image_base64: imageBase64, mime_type: mimeType, storeId } = req.body || {};
    if (!imageBase64 || !mimeType || !storeId) {
      return res.status(400).json({ success: false, error: { code: "SCAN_INPUT_REQUIRED", message: "image_base64, mime_type, and storeId are required." } });
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(storeId))) {
      return res.status(400).json({ success: false, error: { code: "STORE_ID_INVALID", message: "storeId must be a valid UUID." } });
    }
    if (!/^image\/(jpeg|png|webp)$/i.test(mimeType) || imageBase64.length > 12_000_000) {
      return res.status(413).json({ success: false, error: { code: "SCAN_IMAGE_INVALID", message: "Use a JPEG, PNG, or WebP image up to 9 MB." } });
    }

    const scan = await scanProduct({ actor: req.auth, imageBase64, mimeType, storeId });
    const price = scan.mrp_inr ?? scan.price_suggestion_inr ?? 0;
    const data = await withTransaction((client) => createProduct(client, {
      actor: req.auth,
      input: {
        storeId,
        name: scan.name,
        description: scan.description || null,
        sku: scan.barcode,
        barcode: scan.barcode,
        price,
        stockQty: 0,
        unit: scan.unit,
        isActive: false,
        gstRate: 0,
        gstMode: "no_gst",
        aiScanStatus: "draft",
        aiScanMetadata: scan,
      },
    }));

    res.status(201).json({
      success: true,
      data: { ...data, scan, requiresStoreReview: true },
    });
  }),
);

router.get(
  "/ai-scan/remaining",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR),
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      "select id from stores where owner_user_id=$1 and deleted_at is null order by created_at asc limit 1",
      [req.auth.profile.id],
    );
    const data = rows[0] ? await getRemainingScans(rows[0].id) : null;
    res.json({ success: true, data });
  }),
);

router.get("/earnings", requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `
      select
        s.id as vendor_id,
        s.business_name,
        coalesce(sum(fl.amount) filter (where fl.direction='CREDIT'),0) as credits,
        coalesce(sum(fl.amount) filter (where fl.direction='DEBIT'),0) as debits
      from stores s
      left join financial_ledger fl on fl.vendor_id = s.id
      where s.owner_user_id=$1
        and s.deleted_at is null
      group by s.id
      order by s.created_at asc
    `,
    [req.auth.profile.id],
  );
  res.json({ success: true, data: rows });
}));

router.post(
  "/photos/upload",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR),
  vendorPhotoUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const { rows: stores } = await query(
      "select id from stores where owner_user_id=$1 and deleted_at is null order by created_at asc limit 1",
      [req.auth.profile.id],
    );
    if (!stores.length) return res.status(404).json({ success: false, error: "Vendor profile not found" });
    const url = `/uploads/vendor-photos/${req.file.filename}`;
    const { rows } = await query(
      `
        insert into vendor_photos (vendor_id, photo_type, url, status)
        values ($1,$2,$3,'PENDING')
        returning *
      `,
      [stores[0].id, req.body?.photoType || "general", url],
    );
    await query(
      "update stores set required_photos_uploaded=true, status='PHOTOS_PENDING', updated_at=now() where id=$1",
      [stores[0].id],
    );
    res.status(201).json({ success: true, data: rows[0] });
  }),
);

export default router;
