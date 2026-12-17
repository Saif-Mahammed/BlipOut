import { Link } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import LangSwitch from "@/components/LangSwitch";
import { ArrowRight, MapPin, Navigation, ShoppingBag, Store, Bike, Search, Footprints, Radio } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useRegion } from "@/lib/region";

const fade = { initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-60px" }, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } };

const Nav = () => {
  const { isAuthed } = useAuth();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-[#FAF7F2]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" data-testid="landing-logo" className="notranslate flex items-center gap-2">
          <img src="/blipout-twa-192.png" alt="" className="h-9 w-9 rounded-xl object-cover" />
          <span className="font-display text-xl font-semibold tracking-tight text-slate-900">BlipOut</span>
        </Link>
        <nav className="ml-8 hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
          <a href="#how" className="hover:text-slate-900">How it works</a>
          <a href="#sellers" className="hover:text-slate-900">For shops & street carts</a>
          <Link to="/shop" className="hover:text-slate-900">Explore stores</Link>
        </nav>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <LangSwitch />
          {isAuthed ? (
            <Link to="/shop" data-testid="landing-open-app" className="inline-flex h-11 items-center whitespace-nowrap rounded-xl bg-[#1C1915] px-3.5 text-sm font-semibold text-[#FAF7F2] hover:bg-[#332D26] sm:px-4">Open BlipOut</Link>
          ) : (
            <>
              <Link to="/login" data-testid="landing-signin" className="inline-flex h-11 items-center whitespace-nowrap rounded-xl px-2.5 text-sm font-semibold text-[#1C1915] hover:bg-[#F3EEE6] sm:px-4">Sign in</Link>
              <Link to="/login?mode=signup" data-testid="landing-signup" className="inline-flex h-11 items-center whitespace-nowrap rounded-xl bg-[#1C1915] px-3.5 text-sm font-semibold text-[#FAF7F2] hover:bg-[#332D26] sm:px-4">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

const Pin = ({ className, label, tone = "ink", live }) => (
  <div className={`absolute flex items-center gap-1.5 ${className}`}>
    <span className={`relative grid h-9 w-9 place-items-center rounded-full shadow-card ring-4 ring-white ${tone === "gold" ? "bg-indigo-400 text-slate-900" : "bg-slate-900 text-white"}`}>
      {live && <span className="live-ping absolute inset-0 rounded-full bg-indigo-400/50" />}
      {tone === "gold" ? <Radio className="relative h-4 w-4" /> : <Store className="h-4 w-4" />}
    </span>
    <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-card">{label}</span>
  </div>
);

const HeroVisual = () => (
  <div className="relative mx-auto aspect-square w-full max-w-[520px]">
    <div className="absolute inset-0 rounded-[32px] border border-slate-200 bg-white shadow-card-hover" />
    <svg className="absolute inset-0 h-full w-full rounded-[32px] opacity-60" aria-hidden>
      <defs><pattern id="street" width="56" height="56" patternUnits="userSpaceOnUse"><path d="M56 0H0V56" fill="none" stroke="#E7E0D5" strokeWidth="1.5" /></pattern></defs>
      <rect width="100%" height="100%" fill="url(#street)" />
      <path d="M0 340 C 140 300, 220 420, 520 360" stroke="#F3EEE6" strokeWidth="26" fill="none" />
      <path d="M180 0 C 210 160, 150 300, 240 520" stroke="#F3EEE6" strokeWidth="22" fill="none" />
    </svg>
    <div className="absolute left-1/2 top-1/2 aspect-square w-[72%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-slate-900/25 bg-indigo-400/[0.06]" />
    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
      <span className="relative grid h-12 w-12 place-items-center rounded-full bg-slate-900 text-white ring-8 ring-white shadow-card-hover"><MapPin className="h-5 w-5" /></span>
    </div>
    <Pin className="float-a left-[6%] top-[18%] sm:left-[14%] sm:top-[22%]" label="Shop" />
    <Pin className="float-b right-[6%] top-[30%] sm:right-[10%]" label="Street Cart · Live" tone="gold" live />
    <Pin className="float-b bottom-[22%] left-[8%] sm:bottom-[20%] sm:left-[20%]" label="Pickup" />
    <Pin className="float-a bottom-[14%] right-[8%] sm:right-[16%]" label="Delivery" />
    <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white">Within 10 km of you</span>
  </div>
);

const ROLES = [
  { icon: ShoppingBag, key: "customer", title: "Customer", text: "Discover nearby stores and street carts, check live availability, and choose the options each seller provides.", cta: "Start exploring", to: "/shop" },
  { icon: Store, key: "shop", title: "Shop / Store", text: "Share your catalog, update stock, and receive nearby orders.", cta: "List my shop", to: "/login?mode=signup&as=shop" },
  { icon: Radio, key: "thela", title: "Street Cart", text: "Mobile cart or stall — pin today's live location so nearby buyers can find you.", cta: "List my street cart", to: "/login?mode=signup&as=thela", accent: true },
];

const STEPS = [
  [Search, "Open BlipOut", "See shops and street carts within 10 km, live open status, and available products."],
  [Footprints, "Walk in or order", "Get directions, choose pickup, or ask the store about an option it offers."],
  [Bike, "Pay direct", "Pay the shop directly with UPI or card via Razorpay. No middleman markup."],
];

const Marquee = ({ words }) => (
  <div data-testid="landing-marquee" className="notranslate relative overflow-hidden border-y border-slate-900 bg-slate-900 py-4 text-white">
    <div className="marquee flex w-max gap-10 whitespace-nowrap font-display text-lg font-medium">
      {[0, 1].map((k) => (
        <div key={k} aria-hidden={k === 1} className="flex gap-10">
          {words.map((w) => <span key={w} className="flex items-center gap-10">{w}<span className="h-1.5 w-1.5 rounded-full bg-indigo-400" /></span>)}
        </div>
      ))}
    </div>
  </div>
);

export default function Landing() {
  const region = useRegion();
  const { scrollY } = useScroll();
  const mapY = useTransform(scrollY, [0, 700], [0, -70]);
  const textY = useTransform(scrollY, [0, 700], [0, 40]);
  const blobY = useTransform(scrollY, [0, 700], [0, 160]);
  return (
    <div data-testid="page-landing" className="min-h-screen overflow-x-hidden bg-[#FAF7F2] text-slate-700">
      <Nav />
      <section className="relative overflow-hidden">
        <motion.div style={{ y: blobY }} className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-indigo-300/25 blur-3xl" />
        <motion.div style={{ y: textY }} className="pointer-events-none absolute -left-32 top-1/2 h-72 w-72 rounded-full bg-emerald-200/25 blur-3xl" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-12 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:px-8 lg:pb-28 lg:pt-20">
          <motion.div {...fade}>
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-card">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
              <span><span className="notranslate font-semibold text-indigo-700">{region.badge}</span> · hyperlocal, the way your street works</span>
            </span>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.02] text-slate-900 sm:text-5xl lg:text-6xl">
              Your neighbourhood, <span className="bg-gradient-to-r from-indigo-600 to-indigo-400 bg-clip-text text-transparent">in stock</span> and one tap away.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
              Find grocery stores, pharmacies, bakeries, and street carts nearby. See what's open, check availability, and order directly from the store.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link to="/shop" data-testid="hero-explore-btn" className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 text-sm font-semibold text-white shadow-card-hover hover:bg-slate-800">
                Explore nearby stores <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link to="/login?mode=signup" data-testid="hero-seller-btn" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-900 hover:border-slate-900">
                List your shop or street cart
              </Link>
            </div>
          </motion.div>
          <motion.div {...fade} transition={{ ...fade.transition, delay: 0.1 }} style={{ y: mapY }}><HeroVisual /></motion.div>
        </div>
      </section>

      <Marquee words={region.words} />

      <section id="sellers" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <motion.div {...fade} className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600"><span className="notranslate">{region.label}</span> · one app, three ways in</p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight text-slate-900 sm:text-4xl">Built for the people who keep a street alive.</h2>
        </motion.div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {ROLES.map((r, i) => (
            <motion.div key={r.key} {...fade} transition={{ ...fade.transition, delay: i * 0.08 }}
              data-testid={`landing-role-${r.key}`}
              className={`group flex flex-col rounded-2xl border p-6 shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-card-hover sm:p-7 ${r.accent ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white"}`}>
              <span className={`grid h-12 w-12 place-items-center rounded-xl ${r.accent ? "bg-indigo-400 text-slate-900" : "bg-slate-100 text-slate-900"}`}><r.icon className="h-5 w-5" /></span>
              <h3 className={`mt-6 font-display text-2xl font-semibold ${r.accent ? "text-white" : "text-slate-900"}`}>{r.title}</h3>
              <p className={`mt-2 flex-1 text-sm leading-6 ${r.accent ? "text-slate-300" : "text-slate-600"}`}>{r.text}</p>
              <Link to={r.to} data-testid={`landing-role-cta-${r.key}`} className={`mt-6 inline-flex items-center gap-1.5 text-sm font-semibold ${r.accent ? "text-indigo-300" : "text-slate-900"}`}>
                {r.cta}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      <section id="how" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <motion.h2 {...fade} className="max-w-xl text-3xl font-semibold leading-tight text-slate-900 sm:text-4xl">From your screen to their counter in three steps.</motion.h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-3">
            {STEPS.map(([Icon, t, d], i) => (
              <motion.li key={t} {...fade} transition={{ ...fade.transition, delay: i * 0.08 }} className="relative">
                <span className="font-display text-6xl font-semibold text-slate-200">0{i + 1}</span>
                <div className="mt-2 flex items-center gap-2"><Icon className="h-5 w-5 text-indigo-600" /><h3 className="text-lg font-semibold text-slate-900">{t}</h3></div>
                <p className="mt-2 text-sm leading-6 text-slate-600">{d}</p>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <motion.div {...fade} className="relative overflow-hidden rounded-[28px] bg-slate-900 px-6 py-14 text-white sm:px-12 lg:px-16">
          <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -bottom-40 -right-40 h-[28rem] w-[28rem] rounded-full border border-white/5" />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">For street cart owners</p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-5xl">Your cart moves. <span className="text-indigo-300">Your customers follow.</span></h2>
              <p className="mt-5 max-w-lg text-slate-300">Parked somewhere new today? One tap pins your live GPS spot, and buyers nearby get walking directions straight to you.</p>
              <Link to="/login?mode=signup&as=thela" data-testid="thela-cta" className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-indigo-400 px-6 text-sm font-semibold text-slate-900 hover:bg-indigo-300">
                List my street cart <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-400/15 px-2.5 py-1 text-xs font-semibold text-indigo-300"><span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />Street Cart · Live Location</span>
              <div className="mt-4 flex h-14 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-slate-900"><Navigation className="h-4 w-4" />Pin My Current GPS Location</div>
              <p className="mt-3 text-center text-xs text-slate-400">Update it every time you move</p>
            </div>
          </div>
        </motion.div>
      </section>

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="notranslate flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-900 font-display font-bold text-indigo-300">b</span>
            <span className="font-display text-lg font-semibold text-slate-900">BlipOut</span>
          </div>
          <div className="flex flex-wrap gap-5 text-sm text-slate-600">
            <Link to="/shop" className="hover:text-slate-900">Explore stores</Link>
            <Link to="/login" className="hover:text-slate-900">Sign in</Link>
            <Link to="/login?mode=signup" className="hover:text-slate-900">Sign up</Link>
            <Link to="/terms" className="hover:text-slate-900">Terms</Link>
            <Link to="/privacy" className="hover:text-slate-900">Privacy</Link>
            <Link to="/refunds" className="hover:text-slate-900">Refunds</Link>
            <Link to="/grievance" className="hover:text-slate-900">Grievance</Link>
          </div>
          <p className="text-xs text-slate-500">© {new Date().getFullYear()} BlipOut · blipout.com</p>
        </div>
      </footer>
    </div>
  );
}
