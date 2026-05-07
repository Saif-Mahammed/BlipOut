import { motion } from "framer-motion";
import { useEffect } from "react";
import { ArrowLeft, Home } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/app-config";

const MotionSection = motion.section;

export default function NotFound() {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "404 — Page Not Found | BlipOut";
  }, []);

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f5f6fa] px-5 py-6 text-[#1e1633]">
      <motion.div
        className="absolute inset-0 -z-10 bg-[linear-gradient(135deg,#f5f6fa_0%,#ffffff_45%,#eeeaff_100%)]"
        animate={{ backgroundPosition: ["0% 0%", "100% 100%", "0% 0%"] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        style={{ backgroundSize: "180% 180%" }}
      />
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-5xl flex-col">
        <BlipOutWordmark />
        <MotionSection
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-1 items-center justify-center py-12"
        >
          <div className="w-full max-w-xl rounded-[2rem] border border-[#1e1633]/8 bg-white px-6 py-10 text-center shadow-[0_24px_60px_rgba(30,22,51,0.08)] sm:px-10">
            <motion.p
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
              className="font-display text-[5.5rem] font-black leading-none tracking-normal text-[#6c5ce7] sm:text-[7rem]"
            >
              404
            </motion.p>
            <h1 className="mt-4 text-3xl font-bold text-[#1e1633]">
              Page not found
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#6f7291] sm:text-base">
              This page may have moved, expired, or never existed. Let&apos;s get you back to BlipOut.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Button
                type="button"
                onClick={() => navigate(ROUTES.HOME)}
                className="rounded-full bg-[#6c5ce7] px-6 text-white hover:bg-[#5b4bd6]"
              >
                <Home className="size-4" />
                Go Home
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => window.history.back()}
                className="rounded-full px-6"
              >
                <ArrowLeft className="size-4" />
                Go back
              </Button>
            </div>
          </div>
        </MotionSection>
      </div>
    </main>
  );
}
