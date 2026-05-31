import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { CheckCircle2, Copy, Loader2, Share2, Users, Zap } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";

const WHATSAPP_SHARE_TEXT = (link) =>
  `Join me on BlipOut — your neighbourhood's fastest delivery app! Sign up here: ${link}`;

function buildSourceTag(searchParams) {
  const utmSource = searchParams.get("utm_source");
  const utmMedium = searchParams.get("utm_medium");
  const utmCampaign = searchParams.get("utm_campaign");
  const parts = [utmSource, utmMedium, utmCampaign].filter(Boolean);
  return parts.length > 0 ? parts.join("|") : "organic";
}

function buildReferralLink(code) {
  return `${window.location.origin}/waitlist?ref=${code}`;
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-50 active:scale-95"
      type="button"
      aria-label="Copy referral link"
    >
      {copied ? <CheckCircle2 size={15} className="text-green-600" /> : <Copy size={15} />}
      {copied ? "Copied!" : "Copy link"}
    </button>
  );
}

function SuccessCard({ referralCode, position }) {
  const referralLink = buildReferralLink(referralCode);
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(WHATSAPP_SHARE_TEXT(referralLink))}`;

  return (
    <Motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-100">
          <CheckCircle2 className="text-green-600" size={28} />
        </div>
        <h2 className="text-xl font-bold text-gray-900">You're on the list!</h2>
        <p className="text-sm text-gray-500">
          You're <span className="font-semibold text-indigo-600">#{position}</span> in line.
          Move up by inviting friends.
        </p>
      </div>

      <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-indigo-500">
          Your referral link
        </p>
        <p className="mb-3 break-all rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-gray-700">
          {referralLink}
        </p>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={referralLink} />
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-lg bg-green-500 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-green-600 active:scale-95"
          >
            <Share2 size={15} />
            Share on WhatsApp
          </a>
        </div>
      </div>

      <p className="text-center text-xs text-gray-400">
        Code: <span className="font-mono font-semibold text-gray-600">{referralCode}</span>
      </p>
    </Motion.div>
  );
}

function SocialProof({ totalReferrals }) {
  if (!totalReferrals || totalReferrals < 1) return null;
  return (
    <Motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-700"
    >
      <Users size={15} className="shrink-0" />
      <span>
        <strong>{totalReferrals}</strong>{" "}
        {totalReferrals === 1 ? "person has" : "people have"} already joined via this link.
      </span>
    </Motion.div>
  );
}

export default function WaitlistSignup() {
  const [searchParams] = useSearchParams();
  const referredBy = searchParams.get("ref") || "";
  const sourceTag = buildSourceTag(searchParams);

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(null);

  const [referralStats, setReferralStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);

  const emailRef = useRef(null);

  useEffect(() => {
    if (!referredBy) return;
    setStatsLoading(true);
    apiRequest(`/api/waitlist/referral/${referredBy}`)
      .then((res) => {
        if (res?.data) setReferralStats(res.data);
      })
      .catch(() => {})
      .finally(() => setStatsLoading(false));
  }, [referredBy]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Email is required.");
      emailRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest("/api/waitlist", {
        method: "POST",
        body: {
          email: trimmedEmail,
          name: name.trim() || undefined,
          phone: phone.trim() || undefined,
          referredBy: referredBy || undefined,
          source: sourceTag,
        },
      });

      if (res?.data) {
        setSuccess({ referralCode: res.data.referralCode, position: res.data.position });
      } else {
        setError("Something went wrong. Please try again.");
      }
    } catch (err) {
      setError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-br from-white via-indigo-50/40 to-purple-50/60 px-4 py-8">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <BlipOutWordmark className="h-8 w-auto" />
        </div>

        <div className="mb-6 text-center">
          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Zap size={12} />
            Launching soon in Koramangala
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 sm:text-3xl">
            Neighbourhood delivery,{" "}
            <span className="text-indigo-600">actually fast.</span>
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Be the first to know when BlipOut opens near you.
          </p>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white/90 p-6 shadow-sm backdrop-blur-sm">
          <AnimatePresence mode="wait">
            {success ? (
              <SuccessCard
                key="success"
                referralCode={success.referralCode}
                position={success.position}
              />
            ) : (
              <Motion.form
                key="form"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onSubmit={handleSubmit}
                className="flex flex-col gap-4"
                noValidate
              >
                {!statsLoading && referralStats && (
                  <SocialProof totalReferrals={referralStats.totalReferrals} />
                )}

                <div className="flex flex-col gap-1">
                  <label htmlFor="email" className="text-sm font-medium text-gray-700">
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={emailRef}
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="name" className="text-sm font-medium text-gray-700">
                    Name{" "}
                    <span className="text-xs font-normal text-gray-400">(optional)</span>
                  </label>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="phone" className="text-sm font-medium text-gray-700">
                    Phone{" "}
                    <span className="text-xs font-normal text-gray-400">(optional)</span>
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
                  />
                </div>

                <AnimatePresence>
                  {error && (
                    <Motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="text-sm text-red-600"
                      role="alert"
                    >
                      {error}
                    </Motion.p>
                  )}
                </AnimatePresence>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Joining…
                    </>
                  ) : (
                    "Join the waitlist"
                  )}
                </button>

                <p className="text-center text-xs text-gray-400">
                  No spam. We'll only reach out when we're ready to launch near you.
                </p>
              </Motion.form>
            )}
          </AnimatePresence>
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          © {new Date().getFullYear()} BlipOut. All rights reserved.
        </p>
      </div>
    </div>
  );
}
