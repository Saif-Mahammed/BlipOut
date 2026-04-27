import { useNavigate } from "react-router-dom";

const PRIVACY = `PRIVACY POLICY

BlipOut ("we," "us," "our") is committed to protecting your personal data. This Policy is published in accordance with applicable Indian technology and data protection law.

1. DATA WE COLLECT
Account data, location data, payment references processed by Razorpay, device data, proof photographs, communications, disputes, and AI assistant conversations.

2. HOW WE USE YOUR DATA
To operate the platform, fulfil orders, process payments, assign deliveries, resolve disputes, send notifications, improve the service, and comply with law.

3. DATA SHARING
We do not sell personal data. We share data only with providers required to operate BlipOut, including Razorpay, Google Maps, Supabase, Google DeepMind, and Groq.

4. DATA RETENTION
Active account data is retained while your account is active. Location broadcast data is purged after 30 days. Proof photographs are retained for 12 months. Account deletion requests may be sent to privacy@blipout.com.

5. SECURITY
We use HTTPS/TLS, bcrypt password hashing, signed JWT sessions, parameterised SQL queries, and rate limiting on sensitive endpoints.

6. YOUR RIGHTS
You may request access, correction, and deletion of your data at privacy@blipout.com.

7. CHANGES
We will notify registered users by email for material changes.

8. CONTACT
privacy@blipout.com`;

export default function PrivacyPolicy() {
  const navigate = useNavigate();
  return (
    <main className="min-h-screen bg-[#f5f6fa] px-4 py-6">
      <section className="mx-auto max-w-3xl rounded-lg bg-white p-5 shadow-sm">
        <button className="min-h-12 rounded-full border px-5 font-semibold" onClick={() => navigate(-1)}>
          Back
        </button>
        <p className="mt-6 text-sm font-semibold uppercase tracking-[0.2em] text-[#6c5ce7]">
          Version 1.0 - Effective 28 April 2026
        </p>
        <div className="mt-4 whitespace-pre-wrap leading-7 text-[#36314f]">{PRIVACY}</div>
      </section>
    </main>
  );
}
