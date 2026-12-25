import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X } from "lucide-react";
import {
  ARIA_GUIDE_CLEAR_EVENT,
  ARIA_GUIDE_EVENT,
  ARIA_GUIDE_TARGETS,
} from "@/lib/ariaGuide";
import { SPRING_SNAPPY } from "@/lib/motion";

/**
 * Clean, crisp Sparkles star mark for Aria (no cat/jinn face).
 * Kept exported as both AriaStarMark and AriaCatOrb for compatibility.
 */
export const AriaStarMark = ({ size = 34, pointDir = null, className = "" }) => {
  const arrowRotate = {
    left: "rotate(180deg)",
    right: "rotate(0deg)",
    up: "rotate(-90deg)",
    down: "rotate(90deg)",
  }[pointDir] || "rotate(0deg)";

  const iconSize = Math.max(14, Math.round(size * 0.52));

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E59500] to-[#C98200] text-[#FFFFFF] shadow-sm ring-1 ring-[#F7F8F7]/25 ${className}`}
      style={{ width: size, height: size }}
    >
      <Sparkles style={{ width: iconSize, height: iconSize }} strokeWidth={2} aria-hidden="true" />
      {pointDir && (
        <span
          className="pointer-events-none absolute -bottom-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-[#22252A] text-[10px] font-bold text-[#F7F8F7] shadow ring-2 ring-[#FFFFFF]"
          style={{ transform: arrowRotate }}
        >
          ➜
        </span>
      )}
    </div>
  );
};

export const AriaCatOrb = AriaStarMark;

export default function AriaGuidePet() {
  const nav = useNavigate();
  const { pathname, search } = useLocation();
  const [guide, setGuide] = useState(null);
  const [pos, setPos] = useState(null);
  const targetElRef = useRef(null);

  const clearSpotlight = useCallback(() => {
    if (targetElRef.current) {
      targetElRef.current.classList.remove("blip-aria-spotlight");
      targetElRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearSpotlight();
    setGuide(null);
    setPos(null);
  }, [clearSpotlight]);

  const positionNextToTarget = useCallback((el) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const bubbleW = Math.min(296, vw - 24);
    const bubbleH = 116;

    let top;
    let left;
    let pointDir = "up";

    if (rect.bottom + bubbleH + 24 < vh) {
      top = rect.bottom + 14;
      left = Math.max(12, Math.min(vw - bubbleW - 12, rect.left + rect.width / 2 - bubbleW / 2));
      pointDir = "up";
    } else if (rect.top - bubbleH - 20 > 12) {
      top = rect.top - bubbleH - 14;
      left = Math.max(12, Math.min(vw - bubbleW - 12, rect.left + rect.width / 2 - bubbleW / 2));
      pointDir = "down";
    } else {
      top = Math.max(76, Math.min(vh - bubbleH - 84, rect.top));
      left = rect.left > vw / 2 ? Math.max(12, rect.left - bubbleW - 14) : Math.min(vw - bubbleW - 12, rect.right + 14);
      pointDir = rect.left > vw / 2 ? "right" : "left";
    }

    setPos({ top, left, width: bubbleW, pointDir });
  }, []);

  const attachTarget = useCallback((activeGuide) => {
    if (!activeGuide) return false;
    const def = ARIA_GUIDE_TARGETS[activeGuide.targetId] || {};
    const selector = activeGuide.selector || def.selector;
    if (!selector) return false;
    const el = document.querySelector(selector);
    if (!el) return false;

    clearSpotlight();
    targetElRef.current = el;
    el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    el.classList.add("blip-aria-spotlight");

    setTimeout(() => positionNextToTarget(el), 300);

    const onTargetClick = () => setTimeout(dismiss, 220);
    el.addEventListener("click", onTargetClick, { once: true });
    return true;
  }, [clearSpotlight, dismiss, positionNextToTarget]);

  useEffect(() => {
    const onGuide = (e) => {
      const detail = e?.detail;
      if (!detail?.targetId) return;
      const def = ARIA_GUIDE_TARGETS[detail.targetId] || {};
      const nextGuide = {
        ...def,
        ...detail,
        title: detail.title || def.title || "Aria Guide",
        message: detail.message || def.message || "Tap the highlighted spot.",
        route: detail.route || def.route || null,
      };
      setGuide(nextGuide);

      const currentUrl = `${pathname}${search}`;
      if (nextGuide.route && currentUrl !== nextGuide.route && pathname !== nextGuide.route.split("?")[0]) {
        nav(nextGuide.route);
        return;
      }
      if (nextGuide.route && nextGuide.route.includes("?") && currentUrl !== nextGuide.route) {
        nav(nextGuide.route);
        return;
      }

      if (!attachTarget(nextGuide)) {
        setTimeout(() => attachTarget(nextGuide), 400);
      }
    };

    const onClear = () => dismiss();
    const onKey = (e) => { if (e.key === "Escape") dismiss(); };

    window.addEventListener(ARIA_GUIDE_EVENT, onGuide);
    window.addEventListener(ARIA_GUIDE_CLEAR_EVENT, onClear);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(ARIA_GUIDE_EVENT, onGuide);
      window.removeEventListener(ARIA_GUIDE_CLEAR_EVENT, onClear);
      window.removeEventListener("keydown", onKey);
    };
  }, [attachTarget, dismiss, nav, pathname, search]);

  useEffect(() => {
    if (!guide) return undefined;
    let attempts = 0;
    const tryAttach = () => {
      if (attachTarget(guide)) return;
      attempts += 1;
      if (attempts < 8) timer = setTimeout(tryAttach, 260);
    };
    let timer = setTimeout(tryAttach, 180);
    const onScrollOrResize = () => {
      if (targetElRef.current) positionNextToTarget(targetElRef.current);
    };
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [guide, pathname, search, attachTarget, positionNextToTarget]);

  useEffect(() => () => clearSpotlight(), [clearSpotlight]);

  return (
    <AnimatePresence>
      {guide && pos && (
        <motion.div
          key={guide.targetId}
          role="status"
          aria-live="polite"
          data-testid="aria-guide-pet"
          initial={{ opacity: 0, scale: 0.94, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 6 }}
          transition={SPRING_SNAPPY}
          style={{ top: pos.top, left: pos.left, width: pos.width }}
          className="fixed z-[60] flex items-center gap-3 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7]/98 p-3.5 shadow-card-hover backdrop-blur-md"
        >
          <AriaStarMark size={40} pointDir={pos.pointDir} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="font-display text-xs font-semibold text-[#E59500]">{guide.title}</p>
              <button
                type="button"
                aria-label="Dismiss guide"
                onClick={dismiss}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[#4E5659] hover:bg-[#DDE3E1] hover:text-[#22252A]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#4E5659]">{guide.message}</p>
            <button
              type="button"
              onClick={dismiss}
              className="mt-2 inline-flex h-8 items-center rounded-lg bg-[#22252A] px-3 text-[11px] font-semibold text-[#E8ECEB] hover:bg-[#E59500]"
            >
              Got it
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
