import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/app-config";

const CONSENT_KEY = "blipout_cookie_consent";
const MotionDiv = motion.div;

export default function CookieConsentBanner() {
  const [isVisible, setIsVisible] = useState(false);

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

  function accept(value) {
    localStorage.setItem(CONSENT_KEY, value);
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
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:gap-3">
            <p className="min-w-0 flex-1 text-[11px] leading-4 sm:text-sm sm:leading-6">
              <span className="sm:hidden">Cookies keep sign-in working. </span>
              <span className="hidden sm:inline">
                We use essential cookies to keep you logged in and improve your experience.{" "}
              </span>
              <Link className="font-semibold text-[#6c5ce7]" to={ROUTES.PRIVACY_POLICY}>
                Privacy policy
              </Link>
            </p>
            <div className="grid shrink-0 grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
              <Button
                type="button"
                onClick={() => accept("essential")}
                variant="outline"
                className="h-9 w-[84px] min-w-0 rounded-full px-2 text-xs sm:h-11 sm:w-auto sm:px-5 sm:text-sm"
              >
                <span className="sm:hidden">Essential</span>
                <span className="hidden sm:inline">Essential Only</span>
              </Button>
              <Button
                type="button"
                onClick={() => accept("all")}
                className="h-9 w-[84px] min-w-0 rounded-full bg-[#6c5ce7] px-2 text-xs text-white hover:bg-[#5b4bd6] sm:h-11 sm:w-auto sm:px-5 sm:text-sm"
              >
                <span className="sm:hidden">Accept</span>
                <span className="hidden sm:inline">Accept All</span>
              </Button>
            </div>
          </div>
        </MotionDiv>
      ) : null}
    </AnimatePresence>
  );
}
