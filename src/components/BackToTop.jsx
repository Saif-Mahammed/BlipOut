import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp } from "lucide-react";

const MotionButton = motion.button;

export default function BackToTop() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsVisible(window.scrollY > 300);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <AnimatePresence>
      {isVisible ? (
        <MotionButton
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+72px)] left-3.5 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-[#BCC5C2] bg-[#F7F8F7]/95 text-[#22252A] shadow-card-hover backdrop-blur hover:bg-[#DDE3E1] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#4E5659]/25 lg:bottom-6 lg:left-6"
          aria-label="Back to top"
        >
          <ArrowUp className="size-5" />
        </MotionButton>
      ) : null}
    </AnimatePresence>
  );
}
