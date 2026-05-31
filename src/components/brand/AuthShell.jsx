import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AmbientBackdrop } from "@/components/brand/AmbientBackdrop";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/app-config";

const fadeUp = {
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
  compactMobile = false,
  homeRoute = ROUTES.HOME,
  brandLogo,
  brandName = "BlipOut",
  children,
}) {
  return (
    <AmbientBackdrop className="min-h-screen bg-[#faf8ff] text-[#131b2e]">
      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-4 sm:px-6 sm:py-5 lg:px-8 safe-area-inset-top safe-area-inset-bottom">
        <MotionDiv
          className="flex min-w-0 items-center justify-between gap-3"
          initial={false}
          animate="visible"
          variants={fadeUp}
        >
          {brandLogo ? (
            <Link to={homeRoute} className="flex min-w-0 items-center gap-3" aria-label={`${brandName} home`}>
              <img
                src={brandLogo}
                alt={`${brandName} logo`}
                className="size-12 rounded-2xl object-cover shadow-[0_12px_28px_rgba(18,12,36,0.18)]"
              />
              <span className="hidden text-lg font-black text-[#131b2e] sm:block">{brandName}</span>
            </Link>
          ) : (
            <BlipOutWordmark />
          )}
          <Button
            asChild
            variant="outline"
            className="rounded-full bg-white/78 px-4"
          >
            <Link to={homeRoute}>
              <ArrowLeft className="size-4" />
              Back home
            </Link>
          </Button>
        </MotionDiv>

        <div className={`grid min-w-0 flex-1 items-start gap-6 py-5 sm:gap-8 sm:py-8 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-16 lg:py-14 ${compactMobile ? "lg:items-start" : ""}`}>
          <MotionDiv
            className={`mx-auto min-w-0 w-full max-w-3xl lg:mx-0 lg:pt-8 ${compactMobile ? "hidden lg:block" : ""}`}
            initial={false}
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

            <h1 className="mt-6 max-w-4xl text-balance break-words font-display text-[2.55rem] font-semibold leading-[1.03] text-[#131b2e] sm:text-[3.65rem] xl:text-[4.35rem]">
              {title}
            </h1>
            <p className="mt-6 max-w-full break-words text-base leading-8 text-[#464555] [overflow-wrap:anywhere] sm:max-w-2xl sm:text-lg">
              {description}
            </p>

            {supportCards.length ? (
              <div className="mt-10 grid gap-4 sm:grid-cols-2">
                {supportCards.map((card) => (
                  <div
                    key={card.title}
                    className={
                      card.variant === "launch"
                        ? "rounded-[1.65rem] border border-[#4f46e5]/24 bg-[linear-gradient(135deg,#ffffff_0%,#f3efff_58%,#ffffff_100%)] px-5 py-5 shadow-[0_22px_54px_rgba(108,92,231,0.16)] ring-1 ring-white/80"
                        : "paper-panel px-5 py-5"
                    }
                  >
                    <p
                      className={`text-xs font-semibold uppercase tracking-[0.18em] ${
                        card.variant === "launch" ? "text-[#4f46e5]" : "text-[#464555]"
                      }`}
                    >
                      {card.kicker || card.title}
                    </p>
                    {card.kicker ? (
                      <p className="mt-2 text-lg font-black leading-6 text-[#131b2e]">
                        {card.title}
                      </p>
                    ) : null}
                    <p className="mt-3 text-sm font-semibold leading-7 text-[#464555]">
                      {card.body}
                    </p>
                    {card.footer ? (
                      <p className="mt-4 rounded-full bg-white px-3 py-2 text-center text-xs font-black text-[#131b2e] shadow-sm">
                        {card.footer}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </MotionDiv>

          <MotionDiv
            initial={false}
            animate="visible"
            variants={fadeUp}
            custom={0.14}
            className="relative mx-auto min-w-0 w-full max-w-2xl lg:mx-0"
          >
            <div className="pulse-glow pointer-events-none absolute inset-x-8 top-10 h-full rounded-[2rem] bg-[#4f46e5]/14 blur-3xl sm:inset-x-12" />
            <div className={`premium-panel relative overflow-hidden border-white/65 bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(245,246,250,0.92))] ${compactMobile ? "p-4 sm:p-6 lg:p-9" : "p-5 sm:p-7 lg:p-9"}`}>
              <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(108,92,231,0.35),transparent)]" />

              <div className={`flex flex-wrap items-center gap-3 ${compactMobile ? "lg:flex" : ""}`}>
                <Badge variant="secondary" className="rounded-full px-3 py-1">
                  {panelLabel}
                </Badge>
              </div>

              <h2 className={`${compactMobile ? "mt-3 text-[1.35rem] sm:mt-5 sm:text-[1.7rem] lg:text-[2rem]" : "mt-5 text-[1.55rem] sm:text-[2rem]"} text-balance font-semibold leading-tight text-[#131b2e]`}>
                {panelTitle}
              </h2>
              <p className={`${compactMobile ? "mt-2 text-sm leading-6 sm:mt-4 sm:leading-7" : "mt-4 text-sm leading-7 sm:text-base"} max-w-full break-words text-[#464555] [overflow-wrap:anywhere]`}>
                {panelBody}
              </p>

              <div className={compactMobile ? "mt-4 sm:mt-7 lg:mt-8" : "mt-8"}>{children}</div>
            </div>
          </MotionDiv>
        </div>
      </div>
    </AmbientBackdrop>
  );
}
