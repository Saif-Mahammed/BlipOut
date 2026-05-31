import crypto from "crypto";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { AppError } from "../utils/app-error.js";

const REFERRAL_CODE_BYTES = 6; // 12 hex chars, collision-resistant at 1k signups

function generateReferralCode() {
  return crypto.randomBytes(REFERRAL_CODE_BYTES).toString("hex");
}

/**
 * Register a new waitlist signup.
 * Returns the created entry with position and referral_code.
 */
export async function createWaitlistSignup({ email, phone, name, referredBy, source, city, ipAddress, userAgent }) {
  if (!email || typeof email !== "string") {
    throw new AppError("Email is required.", 400, "WAITLIST_EMAIL_REQUIRED");
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AppError("Invalid email address.", 400, "WAITLIST_EMAIL_INVALID");
  }

  return withTransaction(async (client) => {
    // Idempotency: return existing entry if already signed up
    const existing = await client.query(
      "select id, email, referral_code, position, created_at from waitlist_signups where lower(email) = $1",
      [normalizedEmail],
    );
    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      return { alreadyRegistered: true, id: row.id, email: row.email, referralCode: row.referral_code, position: row.position };
    }

    // Validate referred_by code exists
    if (referredBy) {
      const ref = await client.query(
        "select referral_code from waitlist_signups where referral_code = $1",
        [referredBy],
      );
      if (ref.rows.length === 0) {
        throw new AppError("Invalid referral code.", 400, "WAITLIST_INVALID_REFERRAL_CODE");
      }
    }

    // Assign position = current count + 1
    const countResult = await client.query("select count(*)::int as cnt from waitlist_signups");
    const position = countResult.rows[0].cnt + 1;

    const referralCode = generateReferralCode();

    const { rows } = await client.query(
      `insert into waitlist_signups
         (email, phone, name, referral_code, referred_by, source, city, position, ip_address, user_agent)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       returning id, email, referral_code, position, created_at`,
      [
        normalizedEmail,
        phone || null,
        name || null,
        referralCode,
        referredBy || null,
        source || "organic",
        city || null,
        position,
        ipAddress || null,
        userAgent || null,
      ],
    );

    const signup = rows[0];

    // Seed referral stats row for this new signup
    await client.query(
      `insert into waitlist_referral_stats (referral_code, signup_id, total_referrals)
       values ($1, $2, 0)
       on conflict (referral_code) do nothing`,
      [signup.referral_code, signup.id],
    );

    // Increment referrer's total_referrals if referred_by is set
    if (referredBy) {
      await client.query(
        `update waitlist_referral_stats
         set total_referrals = total_referrals + 1, updated_at = now()
         where referral_code = $1`,
        [referredBy],
      );
    }

    return {
      alreadyRegistered: false,
      id: signup.id,
      email: signup.email,
      referralCode: signup.referral_code,
      position: signup.position,
      createdAt: signup.created_at,
    };
  });
}

/**
 * Get referral stats and position for a given referral code.
 */
export async function getReferralStats(referralCode) {
  const { rows } = await query(
    `select s.id, s.email, s.position, s.referral_code, s.created_at,
            coalesce(r.total_referrals, 0) as total_referrals
     from waitlist_signups s
     left join waitlist_referral_stats r on r.referral_code = s.referral_code
     where s.referral_code = $1`,
    [referralCode],
  );

  if (rows.length === 0) {
    throw new AppError("Referral code not found.", 404, "WAITLIST_CODE_NOT_FOUND");
  }

  const row = rows[0];
  return {
    referralCode: row.referral_code,
    position: row.position,
    totalReferrals: row.total_referrals,
  };
}

/**
 * Admin: get waitlist summary counts.
 */
export async function getWaitlistSummary() {
  const { rows } = await query(
    `select
       count(*)::int                                            as total_signups,
       count(*) filter (where referred_by is not null)::int    as referred_signups,
       count(distinct referred_by) filter (where referred_by is not null)::int as active_referrers,
       count(*) filter (where created_at >= now() - interval '24 hours')::int  as last_24h
     from waitlist_signups`,
  );
  return rows[0];
}
