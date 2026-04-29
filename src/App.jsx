import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeIndianRupee,
  Building2,
  CheckCircle2,
  Code2,
  Headphones,
  LockKeyhole,
  MapPin,
  Navigation,
  RadioTower,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  WalletCards,
} from "lucide-react";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { ROUTES } from "@/lib/app-config";
import { env } from "@/lib/env";

const roleCards = [
  {
    Icon: ShoppingBag,
    title: "Customer",
    body: "Find nearby stores, pay securely, and track every local handoff.",
    cta: "Start shopping",
    route: ROUTES.LOGIN_CUSTOMER,
    accent: "text-[#6c5ce7]",
  },
  {
    Icon: Store,
    title: "Store owner",
    body: "Bring products online, manage orders, and keep local buyers close.",
    cta: "Open store access",
    route: ROUTES.LOGIN_STORE,
    accent: "text-[#0284c7]",
  },
  {
    Icon: RadioTower,
    title: "Small vendor",
    body: "Go live nearby, handle stop requests, and keep regulars updated.",
    cta: "Small vendor sign in",
    route: ROUTES.LOGIN_THELA,
    accent: "text-[#9a5b00]",
  },
  {
    Icon: Truck,
    title: "Delivery partner",
    body: "Claim pickups, upload proof, and complete deliveries with clarity.",
    cta: "Rider access",
    route: ROUTES.LOGIN_PARTNER,
    accent: "text-[#2563eb]",
  },
];

function getPortalCards(apiUrl) {
  const baseUrl = apiUrl.replace(/\/$/, "");

  return [
    {
      Icon: ShieldCheck,
      title: "Control plane",
      body: "Superior admin access for users, stores, orders, payouts, support load, developer incidents, and live database work.",
      cta: "Open admin",
      href: `${baseUrl}/blipout-admin`,
      accent: "text-[#38bdf8]",
    },
    {
      Icon: Headphones,
      title: "Customer care",
      body: "A focused resolution desk with ticket queues, customer lookup, internal notes, escalation, and order context.",
      cta: "Open care desk",
      href: `${baseUrl}/customer-care`,
      accent: "text-[#f59e0b]",
    },
    {
      Icon: Code2,
      title: "Developer ops",
      body: "A dark operations console for readiness, incidents, backend errors, and daily developer updates.",
      cta: "Open dev portal",
      href: `${baseUrl}/developer-portal`,
      accent: "text-[#60a5fa]",
    },
  ];
}

const workflow = [
  {
    Icon: MapPin,
    title: "Discover",
    body: "Customers see approved stores and small vendors serving their neighbourhood.",
  },
  {
    Icon: WalletCards,
    title: "Pay",
    body: "Razorpay-backed checkout and wallet records keep money movement visible.",
  },
  {
    Icon: Navigation,
    title: "Fulfil",
    body: "Stores and riders coordinate order status, proof, and delivery notes.",
  },
];

const trustItems = [
  "Backend-first orders",
  "Razorpay payment path",
  "Proof-backed delivery",
  "Role-specific dashboards",
];

function SignInMenu() {
  return (
    <div className="group relative">
      <button className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#1e1633]/10 bg-white px-5 text-sm font-bold text-[#1e1633] shadow-[0_14px_32px_rgba(30,22,51,0.08)] transition hover:border-[#6c5ce7]/30 hover:text-[#6c5ce7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#6c5ce7]/15">
        Sign in
        <ArrowRight size={16} />
      </button>
      <div className="absolute right-0 z-20 hidden w-64 pt-3 group-hover:block group-focus-within:block">
        <div className="rounded-2xl border border-[#1e1633]/10 bg-white p-2 shadow-[0_24px_70px_rgba(30,22,51,0.18)]">
          {roleCards.map(({ Icon, title, route, accent }) => (
            <Link
              key={title}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-[#2a2147] transition hover:bg-[#f5f6fa]"
              to={route}
            >
              <Icon className={accent} size={18} />
              {title}
            </Link>
          ))}
          <a
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-[#2a2147] transition hover:bg-[#f5f6fa]"
            href={`${env.apiUrl.replace(/\/$/, "")}/blipout-admin`}
          >
            <LockKeyhole className="text-[#0284c7]" size={18} />
            Operations suite
          </a>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const portalCards = getPortalCards(env.apiUrl);

  return (
    <div className="min-h-screen overflow-hidden bg-[#f5f6fa] font-sans text-[#1e1633]">
      <header className="sticky top-0 z-30 border-b border-[#1e1633]/8 bg-[#f5f6fa]/88 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link to={ROUTES.HOME} aria-label="BlipOut home">
            <BlipOutWordmark />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-bold text-[#4f5270] md:flex">
            <a className="transition hover:text-[#6c5ce7]" href="#how-it-works">
              How it works
            </a>
            <a className="transition hover:text-[#6c5ce7]" href="#access">
              Access
            </a>
            <a className="transition hover:text-[#6c5ce7]" href="#operations">
              Operations
            </a>
            <Link className="transition hover:text-[#6c5ce7]" to={ROUTES.PRIVACY}>
              Privacy
            </Link>
          </nav>
          <SignInMenu />
        </div>
      </header>

      <main>
        <section className="relative px-4 pb-16 pt-10 sm:px-6 sm:pb-20 lg:px-8 lg:pt-14">
          <div className="absolute inset-x-0 top-0 -z-10 h-[620px] bg-[linear-gradient(180deg,#ffffff_0%,#f5f6fa_78%)]" />
          <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.02fr_0.98fr]">
            <div className="max-w-3xl">
              <h1 className="text-balance text-5xl font-black leading-[0.98] tracking-[-0.055em] text-[#1e1633] sm:text-6xl lg:text-7xl">
                Local commerce that feels close, clear, and dependable.
              </h1>
              <p className="mt-6 max-w-2xl text-lg font-medium leading-8 text-[#4f5270] sm:text-xl">
                BlipOut connects customers, nearby stores, small vendors, and delivery partners in one calm operations flow.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#6c5ce7] px-6 text-sm font-black text-white shadow-[0_20px_44px_rgba(108,92,231,0.28)] transition hover:bg-[#5b4bd6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#6c5ce7]/25"
                  to={ROUTES.LOGIN_CUSTOMER}
                >
                  Start shopping
                  <ArrowRight size={18} />
                </Link>
                <Link
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#1e1633]/12 bg-white px-6 text-sm font-black text-[#1e1633] shadow-[0_16px_36px_rgba(30,22,51,0.08)] transition hover:border-[#6c5ce7]/30 hover:text-[#6c5ce7]"
                  to={ROUTES.LOGIN_STORE}
                >
                  Open seller access
                </Link>
              </div>

              <div className="mt-9 grid max-w-2xl gap-3 sm:grid-cols-2">
                {trustItems.map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-3 rounded-2xl border border-[#1e1633]/8 bg-white/82 px-4 py-3 text-sm font-bold text-[#2a2147] shadow-[0_14px_34px_rgba(30,22,51,0.06)]"
                  >
                    <CheckCircle2 className="text-[#0284c7]" size={18} />
                    {item}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative">
              <div className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-[#1e1633] p-4 shadow-[0_34px_90px_rgba(30,22,51,0.26)]">
                <div className="rounded-[1.5rem] bg-[linear-gradient(180deg,#fbfbff_0%,#f1f2fb_100%)] p-4">
                  <div className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 shadow-[0_12px_30px_rgba(30,22,51,0.08)]">
                    <div className="flex items-center gap-3">
                      <img
                        src="/blipout-logo-mark.jpg"
                        alt="BlipOut"
                        className="size-11 rounded-2xl object-cover"
                      />
                      <div>
                        <p className="text-sm font-black text-[#1e1633]">BlipOut Live</p>
                        <p className="text-xs font-semibold text-[#6f7291]">Neighbourhood operations</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#2563eb]/10 px-3 py-1 text-xs font-black text-[#2563eb]">
                      Ready
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_0.82fr]">
                    <div className="rounded-2xl bg-white p-4 shadow-[0_12px_30px_rgba(30,22,51,0.08)]">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#6f7291]">
                          Order flow
                        </p>
                        <ShieldCheck className="text-[#6c5ce7]" size={18} />
                      </div>
                      <div className="mt-5 space-y-4">
                        {["Customer paid", "Store preparing", "Rider assigned"].map((step, index) => (
                          <div key={step} className="flex items-center gap-3">
                            <span className="flex size-8 items-center justify-center rounded-full bg-[#6c5ce7] text-xs font-black text-white">
                              {index + 1}
                            </span>
                            <div className="h-2 flex-1 rounded-full bg-[#e7e8f4]">
                              <div
                                className="h-full rounded-full bg-[#6c5ce7]"
                                style={{ width: `${92 - index * 18}%` }}
                              />
                            </div>
                            <span className="w-28 text-right text-xs font-bold text-[#4f5270]">
                              {step}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-3">
                      <div className="rounded-2xl bg-[#2a2147] p-4 text-white shadow-[0_12px_30px_rgba(30,22,51,0.1)]">
                        <BadgeIndianRupee className="text-[#f1d18a]" size={22} />
                        <p className="mt-4 text-2xl font-black">₹ secure</p>
                        <p className="mt-1 text-xs font-semibold text-white/70">Payment-backed checkout</p>
                      </div>
                      <div className="rounded-2xl border border-[#1e1633]/8 bg-white p-4 shadow-[0_12px_30px_rgba(30,22,51,0.08)]">
                        <Building2 className="text-[#0284c7]" size={22} />
                        <p className="mt-4 text-2xl font-black text-[#1e1633]">4 roles</p>
                        <p className="mt-1 text-xs font-semibold text-[#6f7291]">One product system</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-y border-[#1e1633]/8 bg-white px-4 py-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-black tracking-[-0.045em] text-[#1e1633] sm:text-4xl">
                Built for real local fulfilment.
              </h2>
              <p className="mt-3 text-base font-medium leading-7 text-[#5e627d]">
                The product stays focused on what matters: discovery, payment clarity, order work, and proof.
              </p>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {workflow.map(({ Icon, title, body }) => (
                <article
                  key={title}
                  className="rounded-2xl border border-[#1e1633]/8 bg-[#f9f9fd] p-6 shadow-[0_16px_42px_rgba(30,22,51,0.06)]"
                >
                  <div className="flex size-12 items-center justify-center rounded-2xl bg-white text-[#6c5ce7] shadow-[0_12px_30px_rgba(30,22,51,0.08)]">
                    <Icon size={22} />
                  </div>
                  <h3 className="mt-5 text-xl font-black tracking-[-0.035em] text-[#1e1633]">{title}</h3>
                  <p className="mt-2 text-sm font-medium leading-7 text-[#5e627d]">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="access" className="px-4 py-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="text-3xl font-black tracking-[-0.045em] text-[#1e1633] sm:text-4xl">
                  Choose your BlipOut access.
                </h2>
                <p className="mt-3 max-w-2xl text-base font-medium leading-7 text-[#5e627d]">
                  Each role opens the dashboard made for that workflow, without clutter or local-dev shortcuts.
                </p>
              </div>
            </div>

            <div className="mt-8 grid gap-4 lg:grid-cols-4">
              {roleCards.map(({ Icon, title, body, cta, route, accent }) => (
                <article
                  key={title}
                  className="group flex min-h-[280px] flex-col rounded-2xl border border-[#1e1633]/8 bg-white p-5 shadow-[0_18px_48px_rgba(30,22,51,0.07)] transition hover:-translate-y-1 hover:shadow-[0_28px_68px_rgba(30,22,51,0.12)]"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-[#f5f6fa]">
                      <Icon className={accent} size={23} />
                    </div>
                    <ArrowRight className="text-[#a0a4b8] transition group-hover:translate-x-1 group-hover:text-[#6c5ce7]" size={19} />
                  </div>
                  <h3 className="mt-6 text-xl font-black tracking-[-0.035em] text-[#1e1633]">{title}</h3>
                  <p className="mt-3 flex-1 text-sm font-medium leading-7 text-[#5e627d]">{body}</p>
                  <Link
                    className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-[#1e1633] px-4 text-sm font-black text-white transition hover:bg-[#6c5ce7]"
                    style={{ color: "#ffffff" }}
                    to={route}
                  >
                    <span className="text-white">{cta}</span>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="operations" className="bg-[#07080d] px-4 py-16 text-[#f6f8ff] sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="grid gap-8 lg:grid-cols-[0.86fr_1.14fr] lg:items-end">
              <div>
                <h2 className="text-3xl font-black tracking-[-0.045em] sm:text-4xl">
                  One frontend, three command surfaces.
                </h2>
                <p className="mt-4 max-w-2xl text-base font-medium leading-7 text-[#98a3ba]">
                  The production backend panels are now linked directly from BlipOut so admin, care, and developer work stay one click away from the public product.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#bed0ff]/12 bg-[#10131c] p-4">
                  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#98a3ba]">Admin</p>
                  <p className="mt-3 text-2xl font-black text-[#38bdf8]">Superior</p>
                </div>
                <div className="rounded-2xl border border-[#bed0ff]/12 bg-[#10131c] p-4">
                  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#98a3ba]">Care</p>
                  <p className="mt-3 text-2xl font-black text-[#f59e0b]">Fast</p>
                </div>
                <div className="rounded-2xl border border-[#bed0ff]/12 bg-[#10131c] p-4">
                  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#98a3ba]">Dev</p>
                  <p className="mt-3 text-2xl font-black text-[#60a5fa]">Sharp</p>
                </div>
              </div>
            </div>

            <div className="mt-8 grid gap-4 lg:grid-cols-3">
              {portalCards.map(({ Icon, title, body, cta, href, accent }) => (
                <a
                  key={title}
                  className="group flex min-h-[270px] flex-col rounded-2xl border border-[#bed0ff]/12 bg-[linear-gradient(180deg,#10131c,#0b0d14)] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.24)] transition hover:-translate-y-1 hover:border-[#38bdf8]/40"
                  href={href}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex size-12 items-center justify-center rounded-2xl border border-[#bed0ff]/12 bg-[#07080d]">
                      <Icon className={accent} size={23} />
                    </span>
                    <ArrowRight className="text-[#6f7890] transition group-hover:translate-x-1 group-hover:text-[#38bdf8]" size={19} />
                  </div>
                  <h3 className="mt-6 text-xl font-black tracking-[-0.035em]">{title}</h3>
                  <p className="mt-3 flex-1 text-sm font-medium leading-7 text-[#98a3ba]">{body}</p>
                  <span className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-[#f6f8ff] px-4 text-sm font-black text-[#07080d] transition group-hover:bg-[#38bdf8]">
                    {cta}
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1e1633]/8 bg-white px-4 py-7 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 text-sm font-semibold text-[#5e627d] md:flex-row md:items-center md:justify-between">
          <p>© 2026 BlipOut</p>
          <nav className="flex flex-wrap gap-x-5 gap-y-2">
            <Link className="hover:text-[#6c5ce7]" to={ROUTES.PRIVACY}>Privacy Policy</Link>
            <Link className="hover:text-[#6c5ce7]" to={ROUTES.TERMS_CUSTOMER}>Customer T&C</Link>
            <Link className="hover:text-[#6c5ce7]" to={ROUTES.TERMS_STORE}>Store Owner T&C</Link>
            <Link className="hover:text-[#6c5ce7]" to={ROUTES.TERMS_THELA}>Small Vendor T&C</Link>
            <Link className="hover:text-[#6c5ce7]" to={ROUTES.TERMS_PARTNER}>Delivery Partner T&C</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
