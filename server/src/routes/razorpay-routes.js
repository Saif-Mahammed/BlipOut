import { Router } from "express";
import { env } from "../config/env.js";
import { APP_SETTINGS, ROLES } from "../config/constants.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { requireRole } from "../middleware/require-role.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import {
  getPaymentByGatewayTxnId,
  recordWalletGatewayPayment,
} from "../services/gateway-payment-service.js";
import { getWalletSummary, creditWallet } from "../services/wallet-service.js";
import { notifyWalletTopup } from "../services/whatsapp-service.js";
import {
  assertRazorpayConfigured,
  assertRazorpayOrderContext,
  calculateInclusiveGstPaise,
  createRazorpayOrder,
  fetchPaidRazorpayOrder,
  getRazorpayInstance,
  verifyRazorpaySignature,
} from "../services/razorpay-service.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";
import { parseRupeesToPaise } from "../utils/currency.js";
import { createMultiStoreRazorpayOrder, verifyMultiStoreRazorpayPayment } from "../services/multi-store-checkout-service.js";
import { getTierByKey } from "../services/product-tier-service.js";

const router = Router();
const DEFAULT_WALLET_MIN_TOPUP = 1;
const DEFAULT_WALLET_MAX_TOPUP = 10000;
const WALLET_BALANCE_CAP = 10000;

async function getWalletTopupMax() {
  const { rows } = await query(
    "select value from app_settings where key=$1 limit 1",
    [APP_SETTINGS.WALLET_MAX_TOPUP],
  );
  const configuredMax = Number(rows[0]?.value);
  return Number.isFinite(configuredMax) && configuredMax > 0
    ? configuredMax
    : DEFAULT_WALLET_MAX_TOPUP;
}

async function getWalletTopupMin() {
  const { rows } = await query(
    "select value from app_settings where key=$1 limit 1",
    [APP_SETTINGS.WALLET_MIN_TOPUP],
  );
  const configuredMin = Number(rows[0]?.value);
  return Number.isFinite(configuredMin) && configuredMin > 0
    ? configuredMin
    : DEFAULT_WALLET_MIN_TOPUP;
}

function getPaymentReturnUrl(req) {
  const origin = req.get("origin") || env.appUrl || "https://blipout.com";
  return `${origin.replace(/\/$/, "")}/user-dashboard?razorpay_link_return=1`;
}

router.post(
  "/create-payment-link",
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-create-payment-link",
    max: env.rateLimitPaymentMax,
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(async (req, res) => {
    const { amount, storeId, description } = req.body;
    const amountPaise = Math.round(Number(amount) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      throw new AppError("Invalid amount.", 400, "INVALID_AMOUNT");
    }

    assertRazorpayConfigured();
    const razorpay = getRazorpayInstance();
    const referenceId = `plink_${req.auth.profile.id.slice(0, 8)}_${Date.now()}`;
    const paymentLink = await razorpay.paymentLink.create({
      amount: amountPaise,
      currency: "INR",
      accept_partial: false,
      reference_id: referenceId,
      description: description || "BlipOut order payment",
      customer: {
        name: req.auth.profile.full_name || req.auth.profile.name || "BlipOut Customer",
        email: req.auth.profile.email || undefined,
        contact: req.auth.profile.phone || undefined,
      },
      notify: { sms: false, email: false },
      reminder_enable: false,
      callback_url: getPaymentReturnUrl(req),
      callback_method: "get",
      notes: {
        userId: req.auth.profile.id,
        purpose: "store_order",
        storeId: storeId || "",
      },
    });

    res.json({
      success: true,
      data: {
        id: paymentLink.id,
        paymentLinkId: paymentLink.id,
        referenceId,
        shortUrl: paymentLink.short_url,
        amountPaise,
      },
    });
  }),
);

router.post(
  "/create-order",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-create-order",
    max: env.rateLimitPaymentMax,
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(async (req, res) => {
    if (Array.isArray(req.body?.groups)) {
      if (![ROLES.CUSTOMER, ROLES.ADMIN].includes(req.auth.profile.default_role)) {
        throw new AppError("Store orders require a customer account.", 403, "FORBIDDEN");
      }
      const checkout = await createMultiStoreRazorpayOrder({
        actor: req.auth,
        body: req.body,
        idempotencyKey: req.get("Idempotency-Key"),
      });
      res.json({ success: true, data: checkout });
      return;
    }
    const { amount, type, storeId, transferAmount } = req.body;
    const configuredAmounts = {
      thela: env.thelaSubscriptionAmountPaise,
      store: env.storeOnboardingAmountPaise,
    };
    const configuredAmount = configuredAmounts[type];
    if (configuredAmount) {
      if (type === "thela" && req.auth.profile.default_role !== ROLES.THELA_VENDOR) {
        throw new AppError("Small-vendor payments require a small-vendor account.", 403, "FORBIDDEN");
      }
      if (type === "store" && ![ROLES.STORE_OWNER, ROLES.ADMIN].includes(req.auth.profile.default_role)) {
        throw new AppError("Store onboarding payments require a store-owner account.", 403, "FORBIDDEN");
      }
      assertRazorpayConfigured();
      const razorpay = getRazorpayInstance();
      const order = await razorpay.orders.create({
        amount: configuredAmount,
        currency: "INR",
        receipt: [type, req.auth.profile.id.slice(0, 8), Date.now()].join("_"),
        notes: { userId: req.auth.profile.id, purpose: `${type}_onboarding` },
      });
      res.json({
        success: true,
        data: {
          orderId: order.id,
          id: order.id,
          amountPaise: configuredAmount,
          amount: configuredAmount,
          keyId: process.env.RAZORPAY_KEY_ID,
          currency: "INR",
        },
      });
      return;
    }

    if (req.auth.profile.default_role === ROLES.THELA_VENDOR) {
      throw new AppError("Small-vendor payments must use the vendor renewal flow.", 403, "FORBIDDEN");
    }

    let topupAmountPaise;
    try {
      topupAmountPaise = parseRupeesToPaise(amount);
    } catch {
      throw new AppError("Invalid amount.", 400, "INVALID_AMOUNT");
    }
    if (topupAmountPaise < 100) throw new AppError("Wallet top-up must be at least ₹1.", 400, "INVALID_AMOUNT");
    const topupAmount = topupAmountPaise / 100;

    if (storeId) {
      if (![ROLES.CUSTOMER, ROLES.ADMIN].includes(req.auth.profile.default_role)) {
        throw new AppError("Store order payments require a customer account.", 403, "FORBIDDEN");
      }

      const amountRupees = Number(amount);
      const amountPaise = Math.round(amountRupees * 100);
      const transferAmountRupees = Number(transferAmount ?? amountRupees);
      const transferAmountPaise = Math.round(transferAmountRupees * 100);
      if (
        !Number.isFinite(amountRupees) ||
        !Number.isFinite(transferAmountRupees) ||
        amountPaise < 100 ||
        transferAmountPaise < 1
      ) {
        throw new AppError("Invalid seller payment amount.", 400, "INVALID_STORE_PAYMENT_AMOUNT");
      }
      const payableTransferAmountPaise = Math.min(transferAmountPaise, amountPaise);

      const store = await withTransaction(async (client) => {
        const result = await client.query(
          `select id, razorpay_route_account_id, payout_setup_status, kyc_status,
                  onboarding_status, is_blocklisted
           from stores
           where id = $1 and deleted_at is null
           limit 1`,
          [storeId],
        );
        if (!result.rowCount) {
          throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
        }
        if (result.rows[0].kyc_status !== "VERIFIED" || result.rows[0].onboarding_status !== "approved" || result.rows[0].is_blocklisted) {
          throw new AppError("This store is not verified for selling.", 409, "SELLER_KYC_REQUIRED");
        }
        return result.rows[0];
      });
      const routeTransfersEnabled = process.env.RAZORPAY_ROUTE_TRANSFERS_ENABLED === "true";
      const routeReady =
        routeTransfersEnabled &&
        store.payout_setup_status === "active" &&
        store.razorpay_route_account_id;
      const transferPayload = routeReady
        ? {
            transfers: [
              {
                account: store.razorpay_route_account_id,
                amount: payableTransferAmountPaise,
                currency: "INR",
                notes: {
                  userId: req.auth.profile.id,
                  storeId,
                  purpose: "store_order_seller_payout",
                },
                linked_account_notes: ["userId", "storeId", "purpose"],
                on_hold: true,
              },
            ],
          }
        : {};
      const order = await createRazorpayOrder({
        amount: amountPaise,
        currency: "INR",
        receipt: `so_${req.auth.profile.id.slice(0, 8)}_${Date.now()}`,
        partial_payment: false,
        ...transferPayload,
        notes: {
          userId: req.auth.profile.id,
          purpose: "store_order",
          storeId,
          routeAccountId: store.razorpay_route_account_id || "",
          transferAmountPaise: String(payableTransferAmountPaise),
          requestedTransferAmountPaise: String(transferAmountPaise),
          payoutMode: routeReady ? "razorpay_route" : "platform_hold_manual_payout",
        },
      });

      res.json({
        success: true,
        data: {
          ...order,
          orderId: order.id,
          amountPaise: order.amount,
          transferAmountPaise: payableTransferAmountPaise,
          requestedTransferAmountPaise: transferAmountPaise,
          routeTransferId: order.transfers?.[0]?.id || null,
          routeTransferStatus: order.transfers?.[0]?.status || null,
          keyId: process.env.RAZORPAY_KEY_ID,
        },
      });
      return;
    }

    const walletTopupMax = await getWalletTopupMax();
    if (topupAmount > walletTopupMax) {
      throw new AppError(
        `Wallet top-up cannot exceed ₹${walletTopupMax}.`,
        400,
        "WALLET_TOPUP_LIMIT_EXCEEDED",
      );
    }
    const walletTopupMin = await getWalletTopupMin();
    if (topupAmount < walletTopupMin) {
      throw new AppError(
        `Wallet top-up must be at least ₹${walletTopupMin}.`,
        400,
        "WALLET_TOPUP_MIN_NOT_MET",
      );
    }

    const walletRow = await query(
      "select current_balance from wallets where user_id = $1",
      [req.auth.profile.id],
    );
    const currentBalance = Number(walletRow.rows[0]?.current_balance || 0);
    if (currentBalance + topupAmount > WALLET_BALANCE_CAP) {
      const allowable = Math.max(0, WALLET_BALANCE_CAP - currentBalance);
      throw new AppError(
        allowable > 0
          ? `You can only add ₹${allowable} more. Wallet balance cannot exceed ₹${WALLET_BALANCE_CAP}.`
          : `Your wallet is at the maximum balance of ₹${WALLET_BALANCE_CAP}.`,
        400,
        "WALLET_BALANCE_CAP_EXCEEDED",
      );
    }

    assertRazorpayConfigured();

    const razorpay = getRazorpayInstance();
    const order = await razorpay.orders.create({
      amount: topupAmountPaise,
      currency: "INR",
      receipt: `wt_${req.auth.profile.id.slice(0, 8)}_${Date.now()}`,
      notes: { userId: req.auth.profile.id, purpose: "wallet_topup" },
    });

    res.json({
      success: true,
      data: {
        ...order,
        orderId: order.id,
        amountPaise: order.amount,
        keyId: process.env.RAZORPAY_KEY_ID,
      },
    });
  })
);

router.post(
  "/verify-store-order",
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-verify-store-order",
    max: env.rateLimitPaymentMax,
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, storeId } = req.body;

    verifyRazorpaySignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });
    const razorpayOrder = await fetchPaidRazorpayOrder(razorpay_order_id);
    assertRazorpayOrderContext(razorpayOrder, {
      userId: req.auth.profile.id,
      purpose: "store_order",
    });

    if (storeId && razorpayOrder.notes?.storeId !== storeId) {
      throw new AppError("Payment store mismatch.", 400, "PAYMENT_STORE_MISMATCH");
    }

    res.json({
      success: true,
      data: {
        gatewayOrderId: razorpay_order_id,
        gatewayPaymentId: razorpay_payment_id,
        amount: Math.round(Number(razorpayOrder.amount || 0)) / 100,
        storeId: razorpayOrder.notes?.storeId || null,
        transferId: razorpayOrder.transfers?.[0]?.id || null,
        transferStatus: razorpayOrder.transfers?.[0]?.status || null,
      },
    });
  }),
);

router.post(
  "/verify-onboarding",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-verify-onboarding",
    max: env.rateLimitPaymentMax,
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(async (req, res) => {
    const {
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
      storeData = {},
    } = req.body;

    verifyRazorpaySignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });
    const razorpayOrder = await fetchPaidRazorpayOrder(razorpay_order_id);
    assertRazorpayOrderContext(razorpayOrder, {
      userId: req.auth.profile.id,
      purpose: "store_onboarding",
      amountPaise: env.storeOnboardingAmountPaise,
    });

    const { rows } = await withTransaction(async (client) => {
      const existingPayment = await client.query(
        `
          select s.*
          from store_onboarding_payments sop
          join stores s on s.id = sop.store_id
          where sop.razorpay_payment_id = $1
            and sop.user_id = $2
          limit 1
        `,
        [razorpay_payment_id, req.auth.profile.id],
      );

      if (existingPayment.rowCount) {
        return existingPayment;
      }

      const storeResult = await client.query(
        `insert into stores (
          business_name, legal_name, description, owner_user_id, onboarding_status,
          is_active, visibility_active, address_line_1, locality_name, city, state,
          pincode, latitude, longitude, phone, email, billing_address, gst_registered,
          vendor_type
        )
        values ($1,$2,$3,$4,'approved',true,true,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,false,$15)
        returning *`,
        [
          storeData.businessName,
          storeData.legalName || storeData.businessName,
          storeData.description || "",
          req.auth.profile.id,
          storeData.address || "",
          storeData.locality || "Locality",
          storeData.city || "City",
          storeData.state || "State",
          storeData.pincode || "000000",
          storeData.lat || null,
          storeData.lon || null,
          storeData.phone || null,
          storeData.email || req.auth.profile.email || "owner@blipout.com",
          storeData.address || "",
          storeData.vendorType === "BIG_STORE" ? "BIG_STORE" : "KIRANA",
        ],
      );
      await client.query(
        `
          insert into store_memberships (store_id, user_id, membership_role)
          values ($1, $2, 'owner')
          on conflict (store_id, user_id) do nothing
        `,
        [storeResult.rows[0].id, req.auth.profile.id],
      );
      await client.query(
        `
          insert into user_roles (user_id, role_id)
          select $1, roles.id
          from roles
          where roles.key = $2
          on conflict (user_id, role_id) do nothing
        `,
        [req.auth.profile.id, ROLES.STORE_OWNER],
      );
      await client.query(
        "insert into store_onboarding_payments (store_id,user_id,razorpay_payment_id,amount_paise,gst_paise,status) values ($1,$2,$3,$4,$5,'paid') on conflict (razorpay_payment_id) do nothing",
        [
          storeResult.rows[0].id,
          req.auth.profile.id,
          razorpay_payment_id,
          env.storeOnboardingAmountPaise,
          calculateInclusiveGstPaise(env.storeOnboardingAmountPaise),
        ],
      );
      return storeResult;
    });

    res.json({ success: true, data: { store: rows[0] } });
  }),
);

router.post(
  "/verify",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-verify",
    max: env.rateLimitPaymentMax,
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(async (req, res) => {
    if (Array.isArray(req.body?.groups)) {
      const checkout = await verifyMultiStoreRazorpayPayment({ actor: req.auth, body: req.body });
      res.json({ success: true, data: checkout });
      return;
    }
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    const userId = req.auth.profile.id;
    verifyRazorpaySignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });
    const razorpayOrder = await fetchPaidRazorpayOrder(razorpay_order_id);
    assertRazorpayOrderContext(razorpayOrder, {
      userId,
      purpose: "wallet_topup",
    });
    const creditAmount = Math.round(Number(razorpayOrder.amount || 0)) / 100;

    if (!Number.isFinite(creditAmount) || creditAmount <= 0) {
      throw new AppError("Invalid Razorpay order amount.", 400, "PAYMENT_AMOUNT_INVALID");
    }

    const result = await withTransaction(async (client) => {
      const existingPayment = await getPaymentByGatewayTxnId(
        client,
        "razorpay",
        razorpay_payment_id,
      );

      if (existingPayment) {
        const walletSummary = await getWalletSummary(client, userId);

        return {
          balance: walletSummary.wallet.current_balance,
          credited: Number(existingPayment.total_amount),
          duplicate: true,
        };
      }

      const payment = await recordWalletGatewayPayment(client, {
        userId,
        amount: creditAmount,
        gatewayProvider: "razorpay",
        gatewayTxnId: razorpay_payment_id,
        metadataJson: {
          razorpay_order_id,
          razorpay_signature,
          razorpay_order_amount_paise: razorpayOrder.amount,
          razorpay_order_status: razorpayOrder.status,
        },
      });

      const walletCredit = await creditWallet(client, {
        userId,
        amount: creditAmount,
        transactionType: "topup",
        referenceType: "payment",
        referenceId: payment.id,
        note: `Razorpay top-up ₹${creditAmount} (${razorpay_payment_id})`,
      });

      return {
        balance: walletCredit.balance,
        credited: creditAmount,
        duplicate: false,
      };
    });

    if (!result.duplicate) {
      const profileResult = await query(
        "select phone, full_name from profiles where id=$1",
        [userId],
      );
      const profile = profileResult.rows[0];
      if (profile?.phone) {
        void notifyWalletTopup({
          phone: profile.phone,
          customerName: profile.full_name?.split(" ")[0] || "there",
          amount: creditAmount,
        }).catch((error) => {
          console.warn("[whatsapp] wallet top-up notification failed", error?.message || error);
        });
      }
    }

    res.json({ success: true, data: result });
  })
);

router.post(
  "/product-tier-order",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({ prefix: "payments-product-tier-order", max: env.rateLimitPaymentMax, windowMs: 60 * 1000, keyBy: "user" }),
  asyncHandler(async (req, res) => {
    assertRazorpayConfigured();
    const { storeId, tierKey } = req.body || {};
    const tier = getTierByKey(tierKey);
    if (!tier || tier.pricePaise <= 0) {
      throw new AppError("Please select a valid paid product tier.", 400, "INVALID_PRODUCT_TIER");
    }
    const { rows } = await query(
      "select id, owner_user_id, business_name from stores where id = $1 and deleted_at is null",
      [storeId],
    );
    const store = rows[0];
    if (!store) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
    if (req.auth.profile.default_role !== ROLES.ADMIN && String(store.owner_user_id) !== String(req.auth.profile.id)) {
      throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
    }

    const rzpOrder = await createRazorpayOrder({
      amount: tier.pricePaise,
      currency: "INR",
      receipt: `tier_${store.id.slice(0, 8)}_${Date.now()}`,
      notes: {
        purpose: "product_tier_upgrade",
        userId: String(req.auth.profile.id),
        storeId: String(store.id),
        tierKey: tier.key,
      },
    });

    await query(
      `insert into store_product_tier_payments
         (store_id, owner_user_id, tier_key, product_limit, amount_rupees, amount_paise, razorpay_order_id, status)
       values ($1, $2, $3, $4, $5, $6, $7, 'created')`,
      [store.id, req.auth.profile.id, tier.key, tier.maxProducts, tier.priceRupees, tier.pricePaise, rzpOrder.id],
    );

    res.json({
      success: true,
      data: {
        orderId: rzpOrder.id,
        amountPaise: tier.pricePaise,
        currency: "INR",
        keyId: env.razorpayKeyId,
        tier,
        storeName: store.business_name,
      },
    });
  }),
);

router.post(
  "/product-tier-verify",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({ prefix: "payments-product-tier-verify", max: env.rateLimitPaymentMax, windowMs: 60 * 1000, keyBy: "user" }),
  asyncHandler(async (req, res) => {
    const { storeId, tierKey, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    const tier = getTierByKey(tierKey);
    if (!tier || tier.pricePaise <= 0) {
      throw new AppError("Invalid product tier.", 400, "INVALID_PRODUCT_TIER");
    }
    verifyRazorpaySignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });
    const razorpayOrder = await fetchPaidRazorpayOrder(razorpay_order_id);
    assertRazorpayOrderContext(razorpayOrder, {
      userId: req.auth.profile.id,
      purpose: "product_tier_upgrade",
    });
    if (String(razorpayOrder.notes?.storeId || "") !== String(storeId)) {
      throw new AppError("Payment order does not match this store.", 403, "PAYMENT_STORE_MISMATCH");
    }
    if (String(razorpayOrder.notes?.tierKey || "") !== String(tier.key)) {
      throw new AppError("Payment order does not match the selected tier.", 400, "PAYMENT_TIER_MISMATCH");
    }
    if (Number(razorpayOrder.amount || 0) < tier.pricePaise) {
      throw new AppError("Payment amount is less than the selected tier price.", 402, "PAYMENT_AMOUNT_MISMATCH");
    }

    const updatedStore = await withTransaction(async (client) => {
      const paymentRes = await client.query(
        `select * from store_product_tier_payments where razorpay_order_id = $1 for update`,
        [razorpay_order_id],
      );
      const paymentRow = paymentRes.rows[0];
      if (!paymentRow) {
        throw new AppError("Product tier payment record not found.", 404, "PAYMENT_ORDER_NOT_FOUND");
      }
      if (String(paymentRow.store_id) !== String(storeId) || String(paymentRow.tier_key) !== String(tier.key)) {
        throw new AppError("Payment record does not match this store or tier.", 400, "PAYMENT_ORDER_MISMATCH");
      }
      if (paymentRow.status === "paid") {
        const existingStore = await client.query(
          "select id, business_name, product_tier, product_limit, product_tier_expires_at from stores where id = $1 and deleted_at is null",
          [storeId],
        );
        return existingStore.rows[0];
      }

      const storeRes = await client.query(
        "select id, owner_user_id from stores where id = $1 and deleted_at is null for update",
        [storeId],
      );
      const store = storeRes.rows[0];
      if (!store) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
      if (req.auth.profile.default_role !== ROLES.ADMIN && String(store.owner_user_id) !== String(req.auth.profile.id)) {
        throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
      }

      await client.query(
        `update store_product_tier_payments
         set status = 'paid', razorpay_payment_id = $2, paid_at = now()
         where razorpay_order_id = $1`,
        [razorpay_order_id, razorpay_payment_id],
      );

      const resStore = await client.query(
        `update stores
         set product_tier = $2,
             product_limit = $3,
             product_tier_expires_at = greatest(coalesce(product_tier_expires_at, now()), now()) + interval '30 days',
             updated_at = now()
         where id = $1
         returning id, business_name, product_tier, product_limit, product_tier_expires_at`,
        [store.id, tier.key, tier.maxProducts],
      );
      return resStore.rows[0];
    });

    res.json({ success: true, data: { store: updatedStore, tier } });
  }),
);

export default router;
