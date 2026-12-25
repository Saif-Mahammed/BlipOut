import PDFDocument from "pdfkit";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import {
  addOrderComment,
  listOrders,
  placeOrder,
  previewReorder,
  previewOrder,
  updateOrderStatus,
  getBuyerDeliveryOtp,
  verifyDeliveryOtp as verifyDeliveryOtpService,
} from "../services/order-service.js";
import { addOrderProof } from "../services/proof-service.js";
import { AppError } from "../utils/app-error.js";
import { sanitizeText } from "../lib/sanitize.js";
import { FEATURE_FLAGS } from "../config/constants.js";
import { assertAssignedDeliveryOrder, deliveryOrderView } from "../services/delivery-partner-service.js";

async function getAccessibleOrder(orderId, profileId, role) {
  if (role === "local_mobility_provider") {
    return deliveryOrderView(await assertAssignedDeliveryOrder({ query }, { userId: profileId, orderId }));
  }
  const { rows } = await query(
    `
      select
        o.*,
        p.full_name as delivery_partner_name,
        p.phone as delivery_partner_phone,
        s.business_name as store_name
      from orders o
      left join delivery_partners dp on dp.id = o.delivery_partner_id
      left join profiles p on p.id = dp.user_id
      left join stores s on s.id = o.store_id
      where o.id = $1
        and o.deleted_at is null
        and (
          $3::boolean
          or o.user_id = $2
          or s.owner_user_id = $2
          or dp.user_id = $2
        )
      limit 1
    `,
    [orderId, profileId, role === "admin"],
  );

  if (!rows[0]) {
    throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
  }

  return rows[0];
}

export async function createOrder(req, res) {
  const data = await withTransaction((client) =>
    placeOrder(client, { actor: req.auth, input: req.body })
  );

  res.status(201).json({ success: true, data });
}

export async function previewOrderTotals(req, res) {
  const data = await withTransaction((client) =>
    previewOrder(client, { actor: req.auth, input: req.body })
  );

  res.json({ success: true, data });
}

export async function reorderOrder(req, res) {
  const data = await withTransaction((client) =>
    previewReorder(client, { actor: req.auth, orderId: req.params.orderId })
  );

  res.json({ success: true, data });
}

export async function getOrders(req, res) {
  const isAdmin = req.auth.profile.default_role === "admin";
  const isStoreOwner = req.auth.profile.default_role === "store_owner";
  const data = await withTransaction((client) =>
    listOrders(client, {
      actor: req.auth,
      filters: {
        userId:
          isAdmin && req.query.scope !== "me"
            ? req.query.userId ?? null
            : isStoreOwner && req.query.storeId
              ? null
              : req.auth.profile.id,
        storeId: req.query.storeId,
        status: req.query.status,
        scope: req.query.scope,
        page: req.query.page,
        limit: req.query.limit,
        cursor: req.query.cursor,
      },
    })
  );

  if (isStoreOwner && req.query.storeId) {
    const rawList = Array.isArray(data?.data) ? data.data : data;
    const list = Array.isArray(rawList)
      ? rawList.map((row) => ({ ...row, customer_phone: null }))
      : rawList;
    return res.json({
      success: true,
      data: list,
      orders: list,
      items: list,
      pagination: data?.pagination ?? null,
    });
  }

  res.json({ success: true, data });
}

export async function getOrderDetails(req, res) {
  const order = await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );

  const [itemResult, proofResult, commentResult, refundResult] = await Promise.all([
    query("select * from order_items where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from order_proofs where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from order_comments where order_id = $1 order by created_at asc", [req.params.orderId]),
    query(
      `select coalesce(sum(amount) filter (where status in ('completed', 'processing', 'pending')), 0) as refunded_amount,
              bool_or(status in ('processing', 'pending')) as has_processing,
              bool_or(gateway_refund_id is not null) as has_gateway_refund
       from refund_operations where order_id = $1`,
      [req.params.orderId],
    ),
  ]);
  const refundAmount = Number(refundResult.rows[0]?.refunded_amount || 0);
  const refund = refundAmount > 0 ? {
    status: refundResult.rows[0]?.has_processing ? "processing" : refundResult.rows[0]?.has_gateway_refund ? "initiated" : "processed",
    amount: refundAmount,
    note: refundResult.rows[0]?.has_gateway_refund
      ? "Refund submitted to the payment provider. Bank posting time may vary."
      : "Refund credited to your BlipOut wallet.",
  } : order.payment_status === "refunded" ? {
    status: "processing",
    amount: Number(order.grand_total || 0),
    note: "This order was cancelled and your refund is being processed.",
  } : null;
  const buyerProtection = order.user_id === req.auth.profile.id
    ? await withTransaction((client) => getBuyerDeliveryOtp(client, {
        orderId: req.params.orderId,
        buyerId: req.auth.profile.id,
      }))
    : null;

  const safeOrder = req.auth.profile.default_role === "store_owner"
    ? { ...order, customer_phone: null }
    : order;
  res.json({
    success: true,
    data: {
      order: { ...safeOrder, ...(refund ? { refund } : {}), ...(buyerProtection ? { buyerProtection } : {}) },
      items: itemResult.rows,
      proofs: proofResult.rows,
      comments: commentResult.rows,
    },
  });
}

export async function postVerifyDeliveryOtp(req, res) {
  const result = await withTransaction((client) => verifyDeliveryOtpService(client, {
    actor: req.auth,
    orderId: req.params.orderId,
    otp: req.body?.otp,
  }));
  if (result.locked) throw new AppError("Too many incorrect delivery codes. Try again in 15 minutes.", 429, "DELIVERY_OTP_LOCKED");
  if (result.invalidOtp) throw new AppError("The buyer delivery code is incorrect.", 401, "DELIVERY_OTP_INVALID");
  res.json({ success: true, data: { order: req.auth.profile.default_role === "local_mobility_provider" ? deliveryOrderView(result.order) : result.order, duplicate: result.duplicate } });
}

function _escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function _money(value) {
  return `Rs ${Number(value || 0).toFixed(2)}`;
}

function paymentFlowLabel(value, fallback = "online_payment") {
  const labels = {
    razorpay_payment_link: "Razorpay Payment Link",
    razorpay_platform_hold: "Razorpay Online Payment",
    razorpay_route: "Razorpay Route Transfer",
    wallet_ledger: "Wallet Ledger",
    gateway: "Online Payment",
  };
  return labels[value] || labels[fallback] || fallback || "Online Payment";
}

async function _isFeatureEnabled(key) {
  const { rows } = await query("select is_enabled from feature_flags where key=$1", [key]);
  return rows[0]?.is_enabled === true;
}

function buildInvoiceHtml({ invoiceNumber, order, customer, address, items, payments, platformGstin, storeGstin, storeGstRegistered, taxTotal, flowLabel, invoiceStatus, tcsGstAmount, tcsItAmount }) {
  const rupee = (v) => "₹" + Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (s) => s == null ? "" : String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const invoiceDate = new Date(order.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const invoiceTime = new Date(order.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

  // Separate GST items (rate > 0) from non-GST items
  const gstItems = items.filter((i) => Number(i.gst_rate_snapshot || 0) > 0);
  const noGstItems = items.filter((i) => Number(i.gst_rate_snapshot || 0) === 0);
  const isGstInvoice = storeGstRegistered && gstItems.length > 0;
  const invoiceTitle = isGstInvoice ? "TAX INVOICE" : noGstItems.length > 0 && gstItems.length === 0 ? "BILL OF SUPPLY" : "TAX INVOICE";

  function buildGstItemRows(itemList, startIdx) {
    return itemList.map((item, i) => {
      const qty = Number(item.quantity || 1);
      const rate = Number(item.unit_price || 0);
      const gstRate = Number(item.gst_rate_snapshot || 0);
      const mode = String(item.gst_mode_snapshot || "intra_gst");
      const taxable = (qty * rate);
      const tax = Number(item.tax_amount || 0);
      const total = Number(item.total_amount || 0);
      const isIntra = mode !== "inter_gst";
      const halfRate = gstRate / 2;
      const halfTax = tax / 2;

      return `<tr>
        <td class="center">${startIdx + i + 1}</td>
        <td>${esc(item.product_name_snapshot)}</td>
        <td class="center">${esc(String(qty))}</td>
        <td class="right">${rupee(rate)}</td>
        <td class="right">${rupee(taxable)}</td>
        ${isIntra
          ? `<td class="center">${halfRate}%</td><td class="right">${rupee(halfTax)}</td><td class="center">${halfRate}%</td><td class="right">${rupee(halfTax)}</td><td class="center">—</td><td class="right">—</td>`
          : `<td class="center">—</td><td class="right">—</td><td class="center">—</td><td class="right">—</td><td class="center">${gstRate}%</td><td class="right">${rupee(tax)}</td>`
        }
        <td class="right bold">${rupee(total)}</td>
      </tr>`;
    }).join("");
  }

  function buildNoGstItemRows(itemList, startIdx) {
    return itemList.map((item, i) => {
      const qty = Number(item.quantity || 1);
      const rate = Number(item.unit_price || 0);
      const total = Number(item.total_amount || 0);
      return `<tr>
        <td class="center">${startIdx + i + 1}</td>
        <td>${esc(item.product_name_snapshot)}</td>
        <td class="center">${esc(String(qty))}</td>
        <td class="right">${rupee(rate)}</td>
        <td class="right bold">${rupee(total)}</td>
      </tr>`;
    }).join("");
  }

  const paymentRowsHtml = (payments.length
    ? payments
    : [{ payment_purpose: order.payment_method, status: order.payment_status, gateway_provider: flowLabel, amount: order.grand_total }])
    .map((p) => `<tr>
      <td>${esc(p.payment_purpose || "payment")}</td>
      <td>${esc(p.gateway_provider === "razorpay" ? flowLabel : (p.gateway_provider || flowLabel))}</td>
      <td class="center"><span class="status-chip ${String(p.status || "").toLowerCase()}">${esc(p.status || "—")}</span></td>
      <td class="right bold">${rupee(p.amount)}</td>
    </tr>`).join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(invoiceTitle)} — ${esc(invoiceNumber)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
    *{box-sizing:border-box;margin:0;padding:0}
    body{background:#E8ECEB;font-family:'Inter',Arial,sans-serif;font-size:13px;color:#22252A;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .print-btn-bar{display:flex;justify-content:center;gap:12px;padding:16px;background:#F7F8F7;border-bottom:1px solid #CFD6D4}
    .print-btn-bar button{min-height:40px;padding:0 20px;border:0;border-radius:10px;font-weight:700;font-size:13px;cursor:pointer;transition:.15s}
    .btn-print{background:#E59500;color:#22252A}
    .btn-print:hover{background:#C98200}
    .btn-close{background:#E8ECEB;color:#353B3E;border:1px solid #BCC5C2}
    .page{max-width:900px;margin:20px auto;padding:0 16px 40px}
    .sheet{background:#F7F8F7;border:1px solid #CFD6D4;border-radius:16px;box-shadow:0 4px 28px rgba(34,37,42,.08);overflow:hidden}
    .inv-header{background:#22252A;padding:28px 32px;display:flex;justify-content:space-between;align-items:flex-start;gap:20px}
    .inv-brand{color:#F7F8F7}
    .inv-brand .logo-mark{width:44px;height:44px;background:#E59500;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;color:#22252A;margin-bottom:8px;letter-spacing:-1px}
    .inv-brand .company{font-size:17px;font-weight:800;line-height:1.2}
    .inv-brand .subtitle{font-size:11px;color:rgba(247,248,247,.72);margin-top:3px}
    .inv-meta{text-align:right;color:#F7F8F7}
    .inv-title{font-size:22px;font-weight:800;letter-spacing:.05em;color:#F7F8F7}
    .inv-num{font-size:13px;color:rgba(247,248,247,.88);margin-top:4px}
    .inv-date{font-size:12px;color:rgba(247,248,247,.7);margin-top:2px}
    .inv-status{display:inline-flex;align-items:center;margin-top:8px;padding:4px 12px;border-radius:999px;font-size:11px;font-weight:700;background:#E59500;color:#22252A;letter-spacing:.04em}
    .parties{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0;border-bottom:1px solid #CFD6D4}
    .party{padding:20px 24px;border-right:1px solid #CFD6D4}
    .party:last-child{border-right:0}
    .party-label{font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#6D7578;margin-bottom:8px}
    .party-name{font-size:14px;font-weight:700;color:#22252A;margin-bottom:4px}
    .party-detail{font-size:12px;color:#4E5659;line-height:1.55}
    .gstin-tag{display:inline-block;background:#FDF3DC;color:#7A4E00;border:1px solid #F0CE86;border-radius:4px;font-size:10px;font-weight:700;padding:2px 7px;margin-top:5px;letter-spacing:.05em}
    .section-block{padding:24px 24px 0}
    .section-head{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#22252A;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #CFD6D4;display:flex;justify-content:space-between;align-items:center}
    .section-badge{background:#FDF3DC;color:#7A4E00;border:1px solid #F0CE86;border-radius:999px;padding:2px 10px;font-size:10px;font-weight:700}
    table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px}
    th{background:#E8ECEB;color:#4E5659;font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;padding:9px 10px;border-bottom:1px solid #CFD6D4;border-top:1px solid #CFD6D4}
    td{padding:10px;border-bottom:1px solid #E8ECEB;vertical-align:top;color:#22252A}
    tr:last-child td{border-bottom:0}
    tr:hover td{background:#E8ECEB}
    .center{text-align:center}
    .right{text-align:right}
    .bold{font-weight:700}
    .nogst-note{font-size:11px;color:#6D7578;font-style:italic;margin:8px 0 0}
    .totals-wrap{display:flex;justify-content:flex-end;padding:0 24px 8px}
    .totals-table{width:min(380px,100%)}
    .totals-table td{padding:8px 10px;font-size:13px}
    .totals-table .lbl{color:#4E5659}
    .totals-table .val{text-align:right;font-weight:600}
    .totals-table .grand td{background:#22252A;color:#F7F8F7;font-size:15px;font-weight:800;border-radius:8px}
    .totals-table .tax-note{color:#6D7578;font-size:11px}
    .tax-summary{padding:0 24px 16px}
    .tax-summary-box{background:#E8ECEB;border:1px solid #CFD6D4;border-radius:8px;padding:12px 16px;font-size:12px;color:#4E5659}
    .tax-summary-box strong{color:#22252A}
    .payments-section{padding:0 24px 24px}
    .status-chip{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:.04em}
    .status-chip.paid,.status-chip.captured{background:#E8ECEB;color:#2E7D4F;border:1px solid #B7D4C3}
    .status-chip.pending{background:#FDF3DC;color:#7A4E00;border:1px solid #F0CE86}
    .status-chip.failed{background:#FBECEF;color:#B4233C;border:1px solid #E8B8C0}
    .status-chip.refunded{background:#FDF3DC;color:#7A4E00;border:1px solid #F0CE86}
    .inv-footer{background:#E8ECEB;border-top:1px solid #CFD6D4;padding:16px 24px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
    .footer-note{font-size:11px;color:#6D7578;line-height:1.5;max-width:500px}
    .footer-brand{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#4E5659;text-align:right}
    .footer-brand span{color:#C98200}
    @media print{
      body{background:#fff}
      .print-btn-bar{display:none!important}
      .page{margin:0;padding:0;max-width:100%}
      .sheet{border-radius:0;box-shadow:none}
      @page{size:A4;margin:12mm 10mm}
    }
    @media(max-width:640px){
      .parties{grid-template-columns:1fr}
      .party{border-right:0;border-bottom:1px solid #ededf5}
      .inv-header{flex-direction:column}
      .inv-meta{text-align:left}
      table{display:block;overflow-x:auto;white-space:nowrap}
      .totals-wrap{padding:0 12px 8px}
    }
  </style>
</head>
<body>
  <div class="print-btn-bar">
    <button class="btn-print" onclick="window.print()">🖨 Print / Save as PDF</button>
  </div>
  <main class="page">
    <div class="sheet">
      <!-- HEADER -->
      <div class="inv-header">
        <div class="inv-brand">
          <div class="logo-mark">B</div>
          <div class="company">BlipOut</div>
          <div class="subtitle">Operated by Nocturnix Technologies Pvt. Ltd.</div>
        </div>
        <div class="inv-meta">
          <div class="inv-title">${esc(invoiceTitle)}</div>
          <div class="inv-num">${esc(invoiceNumber)}</div>
          <div class="inv-date">${esc(invoiceDate)} · ${esc(invoiceTime)}</div>
          <div class="inv-status">${esc(invoiceStatus)}</div>
        </div>
      </div>

      <!-- PARTIES -->
      <div class="parties">
        <div class="party">
          <div class="party-label">Sold by / Operator</div>
          <div class="party-name">Nocturnix Technologies Pvt. Ltd.</div>
          <div class="party-detail">
            Operating as BlipOut<br>
            Hyperlocal Commerce Platform<br>
            ${platformGstin !== "Not registered" ? `<span class="gstin-tag">GSTIN ${esc(platformGstin)}</span>` : `<span class="gstin-tag" style="background:#fff7ed;color:#9a3412;border-color:#fed7aa">Platform GST pending</span>`}
          </div>
        </div>
        <div class="party">
          <div class="party-label">Fulfilled by (Store)</div>
          <div class="party-name">${esc(order.store_name || "Store")}</div>
          <div class="party-detail">
            ${order.fulfillment_type === "pickup" ? "Fulfillment: Get it myself" : `Rider: ${esc(order.delivery_partner_name || "Assigned when ready")}`}<br>
            ${storeGstRegistered && storeGstin !== "Not registered"
              ? `<span class="gstin-tag">GSTIN ${esc(storeGstin)}</span>`
              : `<span class="gstin-tag" style="background:#E8ECEB;color:#4E5659;border-color:#CFD6D4">Unregistered seller</span>`}
          </div>
        </div>
        <div class="party">
          <div class="party-label">Billed to (Customer)</div>
          <div class="party-name">${esc(customer.full_name || "Customer")}</div>
          <div class="party-detail">
            ${esc(customer.phone || "")}${customer.email ? `<br>${esc(customer.email)}` : ""}<br>
            ${esc(address.address_line_1 || address.address_line1 || address.label || order.delivery_address || "")}
            ${address.address_line_2 ? `, ${esc(address.address_line_2)}` : ""}
            ${address.locality ? `<br>${esc(address.locality)}` : ""}
            ${address.city ? ` · ${esc(address.city)}` : ""}
            ${address.pincode ? ` ${esc(address.pincode)}` : ""}
          </div>
        </div>
      </div>

      ${gstItems.length > 0 ? `
      <!-- GST ITEMS SECTION -->
      <div class="section-block">
        <div class="section-head">
          Taxable Items (GST applicable)
          <span class="section-badge">${gstItems.length} item${gstItems.length > 1 ? "s" : ""}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th class="center" style="width:36px">#</th>
              <th>Description</th>
              <th class="center">Qty</th>
              <th class="right">Rate</th>
              <th class="right">Taxable Value</th>
              <th class="center">CGST %</th>
              <th class="right">CGST ₹</th>
              <th class="center">SGST %</th>
              <th class="right">SGST ₹</th>
              <th class="center">IGST %</th>
              <th class="right">IGST ₹</th>
              <th class="right">Total</th>
            </tr>
          </thead>
          <tbody>${buildGstItemRows(gstItems, 0)}</tbody>
        </table>
      </div>
      ` : ""}

      ${noGstItems.length > 0 ? `
      <!-- NON-GST ITEMS SECTION -->
      <div class="section-block">
        <div class="section-head">
          Items without GST
          <span class="section-badge" style="background:#f9fafb;color:#6b7280">${noGstItems.length} item${noGstItems.length > 1 ? "s" : ""}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th class="center" style="width:36px">#</th>
              <th>Description</th>
              <th class="center">Qty</th>
              <th class="right">Rate</th>
              <th class="right">Amount</th>
            </tr>
          </thead>
          <tbody>${buildNoGstItemRows(noGstItems, gstItems.length)}</tbody>
        </table>
        <p class="nogst-note">* Items listed above are sold by an unregistered seller or are exempt from GST. No tax credit is available on these items.</p>
      </div>
      ` : ""}

      ${!items.length ? `<div class="section-block" style="padding-bottom:16px"><p style="color:#9ca3af;font-size:13px">No line items found for this order.</p></div>` : ""}

      <!-- TOTALS -->
      <div class="totals-wrap" style="padding-top:16px">
        <table class="totals-table">
          <tr><td class="lbl">Items subtotal</td><td class="val">${rupee(order.subtotal)}</td></tr>
          ${Number(order.product_tax_total || 0) > 0 ? `<tr><td class="lbl">Product GST (CGST + SGST)</td><td class="val">${rupee(order.product_tax_total)}</td></tr>` : ""}
          ${Number(order.delivery_fee || 0) > 0 ? `<tr><td class="lbl">Delivery fee</td><td class="val">${rupee(order.delivery_fee)}</td></tr>` : ""}
          ${Number(order.convenience_fee || 0) > 0 ? `<tr><td class="lbl">Convenience fee</td><td class="val">${rupee(order.convenience_fee)}</td></tr>` : ""}
          ${Number(order.platform_fee || 0) > 0 ? `<tr><td class="lbl">Platform fee</td><td class="val">${rupee(order.platform_fee)}</td></tr>` : ""}
          ${Number(order.platform_fee_tax || 0) > 0 ? `<tr><td class="lbl">Platform GST</td><td class="val">${rupee(order.platform_fee_tax)}</td></tr>` : ""}
          ${Number(order.discount_total || 0) > 0 ? `<tr><td class="lbl" style="color:#059669">Discount</td><td class="val" style="color:#059669">− ${rupee(order.discount_total)}</td></tr>` : ""}
          <tr class="grand"><td>Grand Total (Customer pays)</td><td>${rupee(order.grand_total)}</td></tr>
        </table>
      </div>

      <!-- TAX SUMMARY -->
      ${Number(taxTotal || 0) > 0 ? `
      <div class="tax-summary">
        <div class="tax-summary-box">
          <strong>Total Tax Collected: ${rupee(taxTotal)}</strong>
          ${gstItems.length > 0 ? ` (CGST ${rupee(taxTotal / 2)} + SGST ${rupee(taxTotal / 2)})` : ""}
          &nbsp;·&nbsp; This invoice is generated from immutable order snapshots stored by BlipOut.
          &nbsp;·&nbsp; E. &amp; O.E. Subject to jurisdiction of Indian courts.
        </div>
      </div>` : ""}

      <!-- PAYMENTS -->
      <div class="payments-section">
        <div class="section-head">Payment Details</div>
        <table>
          <thead><tr><th>Purpose</th><th>Method</th><th class="center">Status</th><th class="right">Amount</th></tr></thead>
          <tbody>${paymentRowsHtml}</tbody>
        </table>
      </div>

      <!-- SELLER PAYOUT SUMMARY (TCS) -->
      ${(tcsGstAmount > 0 || tcsItAmount > 0) ? `
      <div class="payments-section">
        <div class="section-head">Seller Payout & TCS Deductions</div>
        <div class="tax-summary-box" style="background:#fff7ed;border-color:#fed7aa;color:#9a3412">
          <strong style="color:#c2410c">Tax Collected at Source (TCS) — Statutory Deductions</strong><br>
          BlipOut, as the e-commerce operator, is required to collect TCS and remit it to the relevant tax authority.<br>
          Sellers may claim credit for these amounts in their respective GST returns (GSTR-8) and Income Tax returns (Form 26AS).
        </div>
        <table style="margin-top:12px">
          <thead><tr><th>Description</th><th>Legal Basis</th><th class="right">Amount</th></tr></thead>
          <tbody>
            <tr><td>Seller subtotal (taxable supply value)</td><td>—</td><td class="right">${rupee(order.subtotal)}</td></tr>
            <tr><td>Product GST (collected from customer)</td><td>CGST + SGST / IGST</td><td class="right">${rupee(order.product_tax_total)}</td></tr>
            <tr><td>BlipOut commission deducted</td><td>Service agreement</td><td class="right" style="color:#dc2626">− ${rupee(order.vendor_commission)}</td></tr>
            ${tcsGstAmount > 0 ? `<tr><td><strong>TCS — GST deducted</strong></td><td style="color:#9a3412">Sec. 52 CGST Act 2017</td><td class="right" style="color:#dc2626"><strong>− ${rupee(tcsGstAmount)}</strong></td></tr>` : ""}
            ${tcsItAmount > 0 ? `<tr><td><strong>TCS — Income Tax deducted</strong></td><td style="color:#9a3412">Sec. 194-O IT Act 1961</td><td class="right" style="color:#dc2626"><strong>− ${rupee(tcsItAmount)}</strong></td></tr>` : ""}
            <tr style="background:#f0fdf4"><td><strong>Net payout to seller</strong></td><td>—</td><td class="right bold" style="color:#15803d"><strong>${rupee(order.store_payout_amount)}</strong></td></tr>
          </tbody>
        </table>
      </div>` : ""}

      <!-- FOOTER -->
      <div class="inv-footer">
        <div class="footer-note">
          This is a computer-generated invoice and does not require a physical signature.<br>
          Records retained for a minimum of 90 days as per applicable regulations.<br>
          Order reference: ${esc(order.order_number || order.id)}
        </div>
        <div class="footer-brand">
          Powered by<br>
          <span>NOCTURNIX TECHNOLOGIES</span><br>
          PRIVATE LIMITED
        </div>
      </div>
    </div>
  </main>
</body>
</html>`;
}

export async function getOrderInvoice(req, res) {
  const order = await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );

  const [itemResult, addressResult, customerResult, paymentResult, storeResult, platformGstinResult] = await Promise.all([
    query("select * from order_items where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from user_addresses where id = $1 limit 1", [order.address_id]),
    query("select full_name, email, phone from profiles where id = $1 limit 1", [order.user_id]),
    query("select * from payments where order_id = $1 order by created_at desc limit 5", [req.params.orderId]),
    query("select gst_registered, gstin from stores where id = $1 limit 1", [order.store_id]),
    query("select value from platform_config where key = 'blipout_gstin' limit 1"),
  ]);

  const address = addressResult.rows[0] || {};
  const customer = customerResult.rows[0] || {};
  const items = itemResult.rows;
  const payments = paymentResult.rows;
  const store = storeResult.rows[0] || {};
  const platformGstin = platformGstinResult.rows[0]?.value || "Not registered";
  const storeGstin = store.gst_registered && store.gstin ? store.gstin : "Not registered";
  const invoiceNumber = `BLIP-${order.order_number || String(order.id).slice(0, 8)}`;
  const invoiceStatus = String(order.payment_status || "").toLowerCase() === "paid" ? "Paid" : order.payment_status || "Pending";
  const flowLabel = paymentFlowLabel(order.payment_flow, order.payment_method);
  const taxTotal =
    Number(order.product_tax_total || 0) +
    Number(order.platform_fee_tax || 0);

  const html = buildInvoiceHtml({
    invoiceNumber,
    order,
    customer,
    address,
    items,
    payments,
    platformGstin,
    storeGstin,
    storeGstRegistered: !!store.gst_registered,
    taxTotal,
    flowLabel,
    invoiceStatus,
    tcsGstAmount: Number(order.tcs_gst_amount || 0),
    tcsItAmount: Number(order.tcs_it_amount || 0),
  });

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  // No Content-Disposition so browser opens it directly (user can print → Save as PDF)
  return res.send(html);
}

export async function postOrderComment(req, res) {
  await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );
  const data = await withTransaction((client) =>
    addOrderComment(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      message: sanitizeText(req.body.message),
    })
  );

  res.status(201).json({ success: true, data });
}

export async function patchOrderStatus(req, res) {
  await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );
  const data = await withTransaction((client) =>
    updateOrderStatus(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      status: req.body.status,
      note: sanitizeText(req.body.note),
    })
  );

  res.json({ success: true, data });
}

export async function uploadOrderProof(req, res) {
  await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );
  const data = await withTransaction((client) =>
    addOrderProof(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      proofType: req.body.proofType,
      file: req.file,
      note: sanitizeText(req.body.note),
    })
  );

  res.status(201).json({ success: true, data });
}
