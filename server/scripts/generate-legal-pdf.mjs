import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const outDir = path.resolve("public");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "BlipOut-Terms-and-Privacy.pdf");

const doc = new PDFDocument({
  size: "A4",
  margins: { top: 56, bottom: 56, left: 54, right: 54 },
  info: {
    Title: "BlipOut — Terms & Conditions and Privacy Policy",
    Author: "BlipOut Technologies",
    Subject: "Terms & Conditions and Privacy Policy",
  },
});

doc.pipe(fs.createWriteStream(outPath));

const INK = "#1C1915";
const MUTED = "#5C544B";
const ACCENT = "#7C5E3C";
const RULE = "#E5DDD0";

function drawHeader() {
  doc
    .rect(54, 46, doc.page.width - 108, 66)
    .fill("#FAF7F2");
  doc
    .fillColor(INK)
    .font("Helvetica-Bold")
    .fontSize(20)
    .text("BlipOut", 70, 60);
  doc
    .fillColor(ACCENT)
    .font("Helvetica")
    .fontSize(10.5)
    .text("Terms & Conditions and Privacy Policy", 70, 86);
  doc
    .fillColor(MUTED)
    .fontSize(9)
    .text("Effective: December 2026  |  blipout.com", doc.page.width - 230, 86, {
      width: 160,
      align: "right",
    });
  doc.moveTo(54, 122).lineTo(doc.page.width - 54, 122).strokeColor(RULE).lineWidth(1).stroke();
  doc.y = 138;
}

function sectionTitle(title) {
  if (doc.y > doc.page.height - 120) doc.addPage();
  doc.moveDown(0.5);
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(13.5).text(title);
  doc.moveTo(54, doc.y + 3).lineTo(doc.page.width - 54, doc.y + 3).strokeColor(RULE).lineWidth(0.7).stroke();
  doc.moveDown(0.6);
}

function subHeading(title) {
  if (doc.y > doc.page.height - 90) doc.addPage();
  doc.fillColor(ACCENT).font("Helvetica-Bold").fontSize(10.5).text(title);
  doc.moveDown(0.2);
}

function body(text) {
  doc.fillColor(INK).font("Helvetica").fontSize(9.8).lineGap(3).text(text, { align: "left" });
  doc.moveDown(0.45);
}

function bullet(text) {
  doc.fillColor(INK).font("Helvetica").fontSize(9.8).lineGap(2.5).text(`•  ${text}`, { indent: 10 });
  doc.moveDown(0.25);
}

drawHeader();

sectionTitle("Part 1: Terms & Conditions");

subHeading("1. Platform Role & Acceptance");
body(
  "BlipOut (blipout.com) operates a hyperlocal commerce platform connecting customers with independent neighborhood stores, street vendors, and store-managed delivery partners. By creating an account, browsing, or placing an order on BlipOut, you agree to these Terms & Conditions."
);

subHeading("2. Accounts & Store-Managed Delivery Partners");
bullet("Customers, store owners, and delivery partners must provide accurate contact details and keep login credentials confidential.");
bullet("Store owners may issue credentials to their own delivery partners and are responsible for deliveries fulfilled by their assigned riders.");
bullet("BlipOut may suspend or terminate accounts involved in fraud, abuse, or policy violations.");

subHeading("3. Orders, Timeouts & Fulfillment SLAs");
bullet("Store Acceptance Window: If a store does not accept a new delivery order within 30 minutes, the order is automatically cancelled and any online payment is refunded.");
bullet("Delivery Completion Window: Once accepted and in motion, delivery orders not completed within 2 hours are automatically cancelled, with paid amounts refunded to the customer.");
bullet("Customers must provide accurate delivery addresses and share the delivery verification OTP only upon receiving the order.");

subHeading("4. Payments, Wallet, Refunds & Disputes");
bullet("Online payments are processed via Razorpay. Wallet balances may only be credited through verified Razorpay top-ups or eligible refunds.");
bullet("Customers may raise a dispute or return request within eligible windows through the Orders or Support section of the app.");
bullet("Disputes are reviewed with order evidence, store responses, and support logs. Approved refunds are credited to the original payment method or BlipOut Wallet.");

subHeading("5. Store Catalog Tiers & Subscriptions");
body(
  "Stores receive a free tier for up to 100 listed products. Additional catalog capacity is billed monthly via Razorpay according to published tiers (101–200 products: Rs 200; 201–400: Rs 300; 401–600: Rs 400; 601–800: Rs 500; 801–1000: Rs 600; scaling by Rs 100 per 200 products up to 2,000 products for Rs 1,100/month)."
);

subHeading("6. Limitation of Liability & Governing Law");
body(
  "Independent stores are solely responsible for product quality, pricing, taxes, and food/goods safety. BlipOut's liability is limited to the value of the disputed order processed through the platform. These terms are governed by the laws of India."
);

sectionTitle("Part 2: Privacy Policy");

subHeading("1. Information We Collect");
bullet("Account Details: Name, email address, phone number, and role profile.");
bullet("Order & Location Data: Delivery addresses, coordinates used to discover nearby stores, order items, and delivery proof/OTP logs.");
bullet("Payment Metadata: Razorpay order/payment references and wallet ledger entries (card/UPI secrets are never stored on BlipOut servers).");

subHeading("2. How We Use Information");
bullet("To process orders, coordinate store fulfillment and delivery, send status notifications, and resolve disputes or support tickets.");
bullet("To power optional in-app AI assistance and automated content moderation for community safety.");
bullet("To detect fraud, enforce platform SLAs, and maintain service reliability.");

subHeading("3. Data Sharing & Third-Party Services");
body(
  "We share only the minimum information required with the fulfilling store, assigned delivery partner, payment processor (Razorpay), and notification/AI providers configured for platform operations. We do not sell personal data."
);

subHeading("4. Data Retention, Security & Account Deletion");
body(
  "Data is stored on secured self-hosted infrastructure with encrypted transport (HTTPS) and hashed credentials. Users may request account deletion from Account Settings; legal and financial ledger records are retained only as required by applicable tax and compliance laws."
);

subHeading("5. Contact & Grievance Officer");
body(
  "For privacy questions, disputes, or account requests, contact BlipOut Support via the in-app Support page or email support@blipout.com."
);

doc.end();
console.log("Generated:", outPath);
