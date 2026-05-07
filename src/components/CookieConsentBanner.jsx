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

  function accept(value) {
    localStorage.setItem(CONSENT_KEY, value);
    setIsVisible(false);
  }

  return (
    <AnimatePresence>
      {isVisible ? (
        <MotionDiv
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 28 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-x-0 bottom-0 z-[110] border-t border-[#1e1633]/10 bg-white px-4 py-4 text-[#1e1633] shadow-[0_-18px_45px_rgba(30,22,51,0.08)]"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-6">
              We use essential cookies to keep you logged in and improve your experience.{" "}
              <Link className="font-semibold text-[#6c5ce7]" to={ROUTES.PRIVACY_POLICY}>
                Privacy policy
              </Link>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => accept("essential")}
                variant="outline"
                className="rounded-full"
              >
                Essential Only
              </Button>
              <Button
                type="button"
                onClick={() => accept("all")}
                className="rounded-full bg-[#6c5ce7] text-white hover:bg-[#5b4bd6]"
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
