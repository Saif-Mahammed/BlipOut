import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PackageSearch, Navigation, BadgeIndianRupee, ArrowRight } from "lucide-react";
import ResponsiveSheet from "@/components/ResponsiveSheet";

const SLIDES = [
  { icon: PackageSearch, title: "Find what's in stock nearby", text: "Browse real neighborhood shops within 10 km.", tone: "from-slate-900 via-slate-800 to-indigo-900" },
  { icon: Navigation, title: "Find the shop your way", text: "Get directions or choose Get it myself. A store may separately offer its own delivery arrangements.", tone: "from-slate-900 via-slate-800 to-emerald-900" },
  { icon: BadgeIndianRupee, title: "Zero middleman markups", text: "Direct neighborhood prices with instant UPI & Razorpay checkout.", tone: "from-slate-900 via-indigo-950 to-slate-800" },
];

export default function Onboarding() {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const close = () => setOpen(false);
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;

  return (
    <>
      <button type="button" className="block py-1 hover:text-[#E59500]" onClick={() => { setI(0); setOpen(true); }}>Shopping guide</button>
      <ResponsiveSheet open={open} onOpenChange={(v) => !v && close()} title="Welcome to BlipOut" testid="onboarding">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">Welcome to BlipOut</span>
        <button data-testid="onboarding-skip" onClick={close} className="rounded-full px-3 py-1.5 text-sm font-semibold text-[#22252A] hover:bg-[#DDE3E1] transition-colors">Skip</button>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25, ease: "easeOut" }}>
          <div className={`relative mt-5 grid aspect-[16/10] place-items-center overflow-hidden rounded-2xl bg-gradient-to-br ${s.tone}`}>
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full border border-[#F7F8F7]/10" />
            <div className="absolute -bottom-16 -left-8 h-48 w-48 rounded-full border border-[#F7F8F7]/10" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,.12),transparent_55%)]" />
            <span className="relative grid h-16 w-16 place-items-center rounded-2xl bg-[#F7F8F7]/10 ring-1 ring-[#F7F8F7]/20 backdrop-blur">
              <s.icon className="h-7 w-7 text-[#F7F8F7]" />
            </span>
          </div>
          <h2 data-testid="onboarding-title" className="mt-6 text-2xl font-semibold tracking-tight text-[#22252A]">{s.title}</h2>
          <p className="mt-2 text-sm leading-6 text-[#6D7578]">{s.text}</p>
        </motion.div>
      </AnimatePresence>
      <div className="mt-7 flex items-center justify-between">
        <div className="flex gap-1.5">
          {SLIDES.map((_, k) => (
            <button key={k} data-testid={`onboarding-dot-${k}`} onClick={() => setI(k)} aria-label={`Slide ${k + 1}`}
              className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${k === i ? "w-6 bg-[#22252A]" : "w-1.5 bg-slate-300"}`} />
          ))}
        </div>
        <button data-testid="onboarding-next" onClick={() => (last ? close() : setI(i + 1))}
          className="group inline-flex h-11 items-center gap-2 rounded-xl bg-[#22252A] px-5 text-sm font-semibold text-[#F7F8F7] hover:bg-slate-800 active:scale-[0.98] transition-[background-color,transform]">
          {last ? "Start exploring" : "Next"}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
      </ResponsiveSheet>
    </>
  );
}
