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
          className="fixed bottom-6 right-6 z-[90] flex h-10 w-10 items-center justify-center rounded-full bg-[#6c5ce7] text-white shadow-lg hover:bg-[#5b4bd6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#6c5ce7]/25"
          aria-label="Back to top"
        >
          <ArrowUp className="size-5" />
        </MotionButton>
      ) : null}
    </AnimatePresence>
  );
}
