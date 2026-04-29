import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AmbientBackdrop } from "@/components/brand/AmbientBackdrop";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/app-config";

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1], delay },
  }),
};

const MotionDiv = motion.div;

export function AuthShell({
  eyebrow,
  title,
  description,
  panelLabel,
  panelTitle,
  panelBody,
  supportCards = [],
  children,
}) {
  return (
    <AmbientBackdrop className="min-h-screen bg-[#f5f6fa] text-[#1e1633]">
      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8 safe-area-inset-top safe-area-inset-bottom">
        <MotionDiv
          className="flex items-center justify-between gap-3"
          initial="hidden"
          animate="visible"
          variants={fadeUp}
        >
          <BlipOutWordmark />
          <Button
            asChild
            variant="outline"
            className="rounded-full bg-white/78 px-4"
          >
            <Link to={ROUTES.HOME}>
              <ArrowLeft className="size-4" />
              Back home
            </Link>
          </Button>
        </MotionDiv>

        <div className="grid flex-1 items-start gap-10 py-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:py-14">
          <MotionDiv
            className="mx-auto w-full max-w-3xl lg:mx-0 lg:pt-8"
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            custom={0.05}
          >
            <Badge
              variant="outline"
              className="rounded-full px-4 py-1.5 text-[0.68rem] uppercase tracking-[0.24em]"
            >
              {eyebrow}
            </Badge>

            <h1 className="mt-6 max-w-4xl text-balance font-display text-[3.1rem] leading-[0.96] tracking-[-0.06em] text-[#1e1633] sm:text-[4.1rem] xl:text-[4.75rem]">
              {title}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-[#6f7291] sm:text-lg">
              {description}
            </p>

            {supportCards.length ? (
              <div className="mt-10 grid gap-4 sm:grid-cols-2">
                {supportCards.map((card) => (
                  <div key={card.title} className="paper-panel px-5 py-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6f7291]">
                      {card.title}
                    </p>
                    <p className="mt-3 text-sm leading-7 text-[#6f7291]">
                      {card.body}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </MotionDiv>

          <MotionDiv
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            custom={0.14}
            className="relative mx-auto w-full max-w-2xl lg:mx-0"
          >
            <div className="pulse-glow pointer-events-none absolute inset-x-8 top-10 h-full rounded-[2rem] bg-[#6c5ce7]/14 blur-3xl sm:inset-x-12" />
            <div className="premium-panel relative overflow-hidden border-white/65 bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(245,246,250,0.92))] p-5 sm:p-7 lg:p-9">
              <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(108,92,231,0.35),transparent)]" />

              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="secondary" className="rounded-full px-3 py-1">
                  {panelLabel}
                </Badge>
              </div>

              <h2 className="mt-5 text-balance text-[1.85rem] font-semibold tracking-[-0.05em] text-[#1e1633] sm:text-[2.25rem]">
                {panelTitle}
              </h2>
              <p className="mt-4 text-sm leading-7 text-[#6f7291] sm:text-base">
                {panelBody}
              </p>

              <div className="mt-8">{children}</div>
            </div>
          </MotionDiv>
        </div>
      </div>
    </AmbientBackdrop>
  );
}
