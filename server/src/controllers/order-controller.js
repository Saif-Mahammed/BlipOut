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
} from "../services/order-service.js";
import { addOrderProof } from "../services/proof-service.js";
import { AppError } from "../utils/app-error.js";
import { sanitizeText } from "../lib/sanitize.js";
import { FEATURE_FLAGS } from "../config/constants.js";

async function getAccessibleOrder(orderId, profileId, role) {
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
  const isDeliveryPartner =
    req.auth.profile.default_role === "local_mobility_provider";
  const data = await withTransaction((client) =>
    listOrders(client, {
      actor: req.auth,
      filters: {
        userId:
          isAdmin && req.query.scope !== "me"
            ? req.query.userId ?? null
            : isStoreOwner && req.query.storeId
              ? null
              : isDeliveryPartner
                ? null
              : req.auth.profile.id,
        storeId: req.query.storeId,
        status: req.query.status,
        scope: req.query.scope,
        deliveryPartnerUserId: isDeliveryPartner ? req.auth.profile.id : null,
        page: req.query.page,
        limit: req.query.limit,
        cursor: req.query.cursor,
      },
    })
  );

  if ((isStoreOwner && req.query.storeId) || isDeliveryPartner) {
    const list = Array.isArray(data?.data) ? data.data : data;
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

  const [itemResult, proofResult, commentResult] = await Promise.all([
    query("select * from order_items where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from order_proofs where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from order_comments where order_id = $1 order by created_at asc", [req.params.orderId]),
  ]);

  res.json({
    success: true,
    data: {
      order,
      items: itemResult.rows,
      proofs: proofResult.rows,
      comments: commentResult.rows,
    },
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function money(value) {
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

async function isFeatureEnabled(key) {
  const { rows } = await query("select is_enabled from feature_flags where key=$1", [key]);
  return rows[0]?.is_enabled === true;
}

function writePdfInvoice({ res, invoiceNumber, order, customer, address, items, payments, platformGstin, storeGstin, taxTotal }) {
  const doc = new PDFDocument({ size: "A4", margin: 42, info: { Title: invoiceNumber } });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${invoiceNumber}.pdf"`);
  doc.pipe(res);

  doc.fontSize(20).fillColor("#1e1633").text("BlipOut Tax Invoice", { continued: false });
  doc.moveDown(0.4).fontSize(9).fillColor("#6f7291")
    .text(`Invoice ${invoiceNumber}`)
    .text(`Order ${order.order_number || order.id}`)
    .text(`Date ${new Date(order.created_at).toLocaleString("en-IN")}`)
    .text(`BlipOut GSTIN: ${platformGstin}`)
    .text(`Store GSTIN: ${storeGstin}`);

  doc.moveDown().fontSize(11).fillColor("#1e1633").text("Customer", { underline: true });
  doc.fontSize(9).fillColor("#4f4b70")
    .text(customer.full_name || "Customer")
    .text(customer.email || "")
    .text(customer.phone || "")
    .text(address.label || address.address_line1 || order.delivery_address || "");

  doc.moveDown().fontSize(11).fillColor("#1e1633").text("Store", { underline: true });
  doc.fontSize(9).fillColor("#4f4b70")
    .text(order.store_name || "Store")
    .text(`Rider: ${order.delivery_partner_name || "Assigned when ready"}`);

  doc.moveDown().fontSize(11).fillColor("#1e1633").text("Items", { underline: true });
  doc.fontSize(8).fillColor("#4f4b70");
  items.forEach((item, index) => {
    const taxable = Number(item.total_amount || 0) - Number(item.tax_amount || 0);
    doc.text(
      `${index + 1}. ${item.product_name_snapshot} | Qty ${item.quantity} | Rate ${money(item.unit_price)} | GST ${item.gst_rate_snapshot || 0}% | Taxable ${money(taxable)} | Tax ${money(item.tax_amount)} | Total ${money(item.total_amount)}`,
      { width: 510 },
    );
  });
  if (!items.length) doc.text("No line items found for this order.");

  doc.moveDown().fontSize(11).fillColor("#1e1633").text("Totals", { underline: true });
  [
    ["Items subtotal", order.subtotal],
    ["Product GST", order.product_tax_total],
    ["Delivery fee", order.delivery_fee],
    ["Convenience fee", order.convenience_fee],
    ["Platform fee", order.platform_fee],
    ["Platform GST", order.platform_fee_tax],
    ["Discount", -Number(order.discount_total || 0)],
    ["Grand total", order.grand_total],
  ].forEach(([label, value]) => doc.fontSize(9).fillColor("#4f4b70").text(`${label}: ${money(value)}`));

  doc.moveDown().fontSize(11).fillColor("#1e1633").text("Payments", { underline: true });
  const paymentRows = payments.length ? payments : [{ payment_purpose: order.payment_method, status: order.payment_status, gateway_provider: order.payment_flow, amount: order.grand_total }];
  paymentRows.forEach((payment) => {
    doc.fontSize(8).fillColor("#4f4b70").text(`${payment.payment_purpose || "payment"} | ${payment.status || ""} | ${payment.gateway_provider || ""} | ${money(payment.amount)}`);
  });

  doc.moveDown().fontSize(8).fillColor("#6f7291")
    .text(`Total tax collected: ${money(taxTotal)}. Generated from immutable order item, tax, payment, payout, and delivery snapshots stored by BlipOut.`);
  doc.end();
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

  const itemRows = items.map((item, index) => {
    const taxable = Number(item.total_amount || 0) - Number(item.tax_amount || 0);
    return `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(item.product_name_snapshot)}</td>
        <td>${escapeHtml(item.quantity)}</td>
        <td>${money(item.unit_price)}</td>
        <td>${escapeHtml(item.gst_rate_snapshot || 0)}% ${escapeHtml(item.gst_mode_snapshot || "no_gst")}</td>
        <td>${money(taxable)}</td>
        <td>${money(item.tax_amount)}</td>
        <td>${money(item.total_amount)}</td>
      </tr>
    `;
  }).join("");

  const paymentRows = payments.length
    ? payments.map((payment) => `
      <tr>
        <td>${escapeHtml(payment.payment_purpose)}</td>
        <td>${escapeHtml(payment.status)}</td>
        <td>${escapeHtml(payment.gateway_provider === "razorpay" ? flowLabel : paymentFlowLabel(payment.gateway_provider, order.payment_method))}</td>
        <td>${money(payment.amount)}</td>
      </tr>
    `).join("")
    : `<tr><td>${escapeHtml(order.payment_method)}</td><td>${escapeHtml(order.payment_status)}</td><td>${escapeHtml(flowLabel)}</td><td>${money(order.grand_total)}</td></tr>`;

  const wantsPdf = req.query.format === "pdf" || String(req.get("accept") || "").includes("application/pdf");
  if (wantsPdf && await isFeatureEnabled(FEATURE_FLAGS.PDF_INVOICE_ENABLED)) {
    return writePdfInvoice({
      res,
      invoiceNumber,
      order,
      customer,
      address,
      items,
      payments,
      platformGstin,
      storeGstin,
      taxTotal,
    });
  }

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(invoiceNumber)}</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;background:#f5f6fa;color:#1e1633;font-family:Arial,Helvetica,sans-serif}
    .page{max-width:980px;margin:0 auto;padding:24px}
    .sheet{background:#fff;border:1px solid #dedcf0;border-radius:14px;padding:24px;box-shadow:0 18px 48px rgba(40,34,88,.08)}
    .top{display:flex;justify-content:space-between;gap:18px;border-bottom:1px solid #ece9ff;padding-bottom:18px}
    h1{margin:0;font-size:28px} h2{font-size:16px;margin:0 0 10px}
    .muted{color:#6f7291;font-size:13px;line-height:1.5}
    .badge{display:inline-flex;align-items:center;border-radius:999px;background:#eaf8ef;color:#18723b;padding:6px 10px;font-weight:800;font-size:12px;margin-top:10px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px}
    .box{border:1px solid #ece9ff;border-radius:8px;padding:14px;background:#faf9ff}
    table{width:100%;border-collapse:collapse;margin-top:18px;font-size:13px}
    th,td{border-bottom:1px solid #ece9ff;padding:10px;text-align:left;vertical-align:top}
    th{background:#f7f5ff;color:#4f4b70;font-size:11px;text-transform:uppercase;letter-spacing:.08em}
    .totals{margin-left:auto;max-width:420px}
    .totals div{display:flex;justify-content:space-between;border-bottom:1px solid #ece9ff;padding:9px 0}
    .total{font-size:18px;font-weight:800}
    .actions{display:flex;justify-content:flex-end;margin:18px 0}
    button{min-height:42px;border:0;border-radius:999px;background:#6c5ce7;color:white;padding:0 18px;font-weight:700}
    @media(max-width:720px){.page{padding:12px}.sheet{padding:16px}.top,.grid{grid-template-columns:1fr;display:grid}table{font-size:12px;display:block;overflow-x:auto;white-space:nowrap}}
    @media print{body{background:#fff}.page{padding:0}.sheet{border:0}.actions{display:none}}
  </style>
</head>
<body>
  <main class="page">
    <div class="actions"><button onclick="window.print()">Print or save PDF</button></div>
    <section class="sheet">
      <div class="top">
        <div>
          <h1>BlipOut Tax Invoice</h1>
          <p class="muted">Invoice ${escapeHtml(invoiceNumber)} · Order ${escapeHtml(order.order_number)} · ${new Date(order.created_at).toLocaleString("en-IN")}</p>
          <span class="badge">${escapeHtml(invoiceStatus)}</span>
        </div>
        <div class="muted">
          <strong>BlipOut local commerce</strong><br>
          BlipOut GSTIN: ${escapeHtml(platformGstin)}<br>
          Payment flow: ${escapeHtml(flowLabel)}<br>
          Records retained in BlipOut order tables for at least 90 days.
        </div>
      </div>
      <div class="grid">
        <div class="box"><h2>Customer</h2><div class="muted">${escapeHtml(customer.full_name || "Customer")}<br>${escapeHtml(customer.email || "")}<br>${escapeHtml(customer.phone || "")}<br>${escapeHtml(address.label || address.address_line1 || order.delivery_address || "")}</div></div>
        <div class="box"><h2>Store</h2><div class="muted">${escapeHtml(order.store_name || "Store")}<br>Store GSTIN: ${escapeHtml(storeGstin)}<br>GST handled using product/store snapshots captured at order time.<br>Rider: ${escapeHtml(order.delivery_partner_name || "Assigned when ready")}</div></div>
      </div>
      <table>
        <thead><tr><th>#</th><th>Item</th><th>Qty</th><th>Rate</th><th>GST</th><th>Taxable</th><th>Tax</th><th>Total</th></tr></thead>
        <tbody>${itemRows || "<tr><td colspan='8'>No line items found for this order.</td></tr>"}</tbody>
      </table>
      <div class="totals">
        <div><span>Items subtotal</span><strong>${money(order.subtotal)}</strong></div>
        <div><span>Product GST</span><strong>${money(order.product_tax_total)}</strong></div>
        <div><span>Delivery fee</span><strong>${money(order.delivery_fee)}</strong></div>
        <div><span>Convenience fee</span><strong>${money(order.convenience_fee)}</strong></div>
        <div><span>Platform fee</span><strong>${money(order.platform_fee)}</strong></div>
        <div><span>Platform GST</span><strong>${money(order.platform_fee_tax)}</strong></div>
        <div><span>Discount</span><strong>- ${money(order.discount_total)}</strong></div>
        <div class="total"><span>Grand total</span><strong>${money(order.grand_total)}</strong></div>
      </div>
      <table>
        <thead><tr><th>Payment</th><th>Status</th><th>Provider</th><th>Amount</th></tr></thead>
        <tbody>${paymentRows}</tbody>
      </table>
      <p class="muted">Total tax collected: ${money(taxTotal)}. This invoice is generated from immutable order item, tax, payment, payout, and delivery snapshots stored by BlipOut.</p>
    </section>
  </main>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${invoiceNumber}.html"`);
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
