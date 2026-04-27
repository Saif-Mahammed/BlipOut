import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: false,
      auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
    });
  }
  return transporter;
}

export async function sendOtpEmail({ to, otp, purpose = "signup" }) {
  if (!env.smtpUser) {
    console.warn("[email-otp] SMTP not configured. OTP for dev:", otp);
    return;
  }

  const subject =
    purpose === "signup" ? "Verify your BlipOut account" : "Your BlipOut OTP";
  await getTransporter().sendMail({
    from: env.smtpFrom,
    to,
    subject,
    text: `Your BlipOut OTP is: ${otp}. It expires in ${env.otpExpiryMinutes} minutes.`,
    html: [
      '<div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">',
      '<h2 style="color:#1e1633;margin:0 0 8px">Your BlipOut OTP</h2>',
      '<p style="color:#6f7291;margin:0 0 24px">',
      "Use this code to verify your account. It expires in ",
      env.otpExpiryMinutes,
      " minutes.</p>",
      '<div style="background:#f5f6fa;border-radius:16px;padding:24px;text-align:center">',
      '<span style="font-size:40px;font-weight:700;color:#6c5ce7;letter-spacing:0.2em">',
      otp,
      "</span></div>",
      '<p style="color:#8a8fab;font-size:13px;margin:24px 0 0">',
      "If you did not request this, you can ignore this email.",
      "</p></div>",
    ].join(""),
  });
}
