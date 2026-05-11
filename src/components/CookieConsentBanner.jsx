import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/app-config";
import { saveCookieConsent } from "@/lib/api";

const CONSENT_KEY = "blipout_cookie_consent";
const CONSENT_SESSION_KEY = "blipout_cookie_consent_session";
const MotionDiv = motion.div;

function getConsentSessionId() {
  const existing = localStorage.getItem(CONSENT_SESSION_KEY);
  if (existing) return existing;
  const nextId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `cookie-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  localStorage.setItem(CONSENT_SESSION_KEY, nextId);
  return nextId;
}

export default function CookieConsentBanner() {
  const [isVisible, setIsVisible] = useState(false);
  const [isManaging, setIsManaging] = useState(false);
  const [preferences, setPreferences] = useState({
    necessary: true,
    analytics: false,
    marketing: false,
  });

  useEffect(() => {
    setIsVisible(!localStorage.getItem(CONSENT_KEY));
  }, []);

  useEffect(() => {
    if (!isVisible || typeof document === "undefined") return undefined;

    const previousPadding = document.body.style.paddingBottom;
    document.body.style.paddingBottom = previousPadding
      ? `calc(${previousPadding} + 72px)`
      : "72px";

    return () => {
      document.body.style.paddingBottom = previousPadding;
    };
  }, [isVisible]);

  function persistConsent(nextPreferences) {
    const normalized = {
      necessary: true,
      analytics: Boolean(nextPreferences.analytics),
      marketing: Boolean(nextPreferences.marketing),
    };

    localStorage.setItem(CONSENT_KEY, JSON.stringify(normalized));
    void saveCookieConsent({
      sessionId: getConsentSessionId(),
      preferences: normalized,
    }).catch(() => {
      // Consent is still stored locally if the network is unavailable.
    });
    setIsVisible(false);
  }

  return (
    <AnimatePresence>
      {isVisible ? (
        <MotionDiv
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 28 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-x-2 bottom-2 z-[110] rounded-2xl border border-[#1e1633]/10 bg-white px-2.5 py-2 text-[#1e1633] shadow-[0_-18px_45px_rgba(30,22,51,0.08)] sm:inset-x-0 sm:bottom-0 sm:rounded-none sm:border-x-0 sm:border-b-0 sm:px-4 sm:py-4"
        >
          <div className="mx-auto grid max-w-6xl gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div>
              <p className="min-w-0 flex-1 text-[11px] leading-4 sm:text-sm sm:leading-6">
                Necessary cookies keep sign-in, checkout, and security working. Analytics and marketing stay off unless you choose them.{" "}
                <Link className="font-semibold text-[#6c5ce7]" to={ROUTES.PRIVACY_POLICY}>
                  Privacy policy
                </Link>
              </p>
              {isManaging ? (
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                  {[
                    ["necessary", "Necessary", "Required for login and checkout.", true],
                    ["analytics", "Analytics", "Helps improve product quality.", false],
                    ["marketing", "Marketing", "Allows optional campaign measurement.", false],
                  ].map(([id, label, help, locked]) => (
                    <label key={id} className="flex items-start gap-2 rounded-xl border border-[#1e1633]/10 bg-[#fbfbff] p-3">
                      <input
                        type="checkbox"
                        checked={Boolean(preferences[id])}
                        disabled={locked}
                        onChange={(event) =>
                          setPreferences((prev) => ({
                            ...prev,
                            [id]: event.target.checked,
                          }))
                        }
                        className="mt-1"
                      />
                      <span>
                        <span className="block font-bold text-[#1e1633]">{label}</span>
                        <span className="block text-[#6f7291]">{help}</span>
                      </span>
                    </label>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-1.5 overflow-hidden sm:w-auto sm:shrink-0 sm:flex sm:flex-wrap sm:gap-2">
              <Button
                type="button"
                onClick={() => persistConsent({ necessary: true, analytics: false, marketing: false })}
                variant="outline"
                className="h-11 w-full max-w-full min-w-0 !shrink rounded-xl px-2 text-[11px] leading-tight !whitespace-normal sm:w-auto sm:rounded-full sm:px-5 sm:text-sm"
              >
                Reject All
              </Button>
              <Button
                type="button"
                onClick={() => setIsManaging((value) => !value)}
                variant="outline"
                className="h-11 w-full max-w-full min-w-0 !shrink rounded-xl px-2 text-[11px] leading-tight !whitespace-normal sm:w-auto sm:rounded-full sm:px-5 sm:text-sm"
              >
                Manage
              </Button>
              <Button
                type="button"
                onClick={() => persistConsent(preferences)}
                variant="outline"
                className="h-11 w-full max-w-full min-w-0 !shrink rounded-xl px-2 text-[11px] leading-tight !whitespace-normal sm:w-auto sm:rounded-full sm:px-5 sm:text-sm"
              >
                Save
              </Button>
              <Button
                type="button"
                onClick={() => persistConsent({ necessary: true, analytics: true, marketing: true })}
                className="h-11 w-full max-w-full min-w-0 !shrink rounded-xl bg-[#6c5ce7] px-2 text-[11px] leading-tight !text-white !whitespace-normal hover:bg-[#5b4bd6] sm:w-auto sm:rounded-full sm:px-5 sm:text-sm"
              >
                Accept All
              </Button>
            </div>
          </div>
        </MotionDiv>
      ) : null}
    </AnimatePresence>
  );
}
