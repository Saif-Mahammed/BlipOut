import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Compass,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  Store,
  Truck,
  Wallet,
} from "lucide-react";
import { SignedIn, SignedOut, useClerk, useUser } from "@/lib/auth";
import { AmbientBackdrop } from "@/components/brand/AmbientBackdrop";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  APP_NAME,
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  getDashboardRoute,
  normalizeRole,
} from "@/lib/app-config";

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] },
  }),
};

const highlights = [
  {
    icon: Compass,
    title: "See stores nearby",
    body: "Customers browse what is actually around them instead of wading through irrelevant listings.",
  },
  {
    icon: Wallet,
    title: "Pay clearly",
    body: "Wallet usage, delivery charges, and platform fees stay visible before checkout.",
  },
  {
    icon: ShieldCheck,
    title: "Track the handoff",
    body: "Orders, delivery proofs, and dispute history stay connected in one place.",
  },
];

const featureCards = [
  {
    title: "Wallet and order clarity",
    body: "Customers can top up, place orders, track payouts, and follow order updates without guessing where the money went.",
  },
  {
    title: "Store-owner control surface",
    body: "Pricing, products, proofs, disputes, comments, and order progression stay organized inside one operating dashboard.",
  },
  {
    title: "Hyperlocal discovery",
    body: "Nearby stores, category-based browsing, deal windows, flash drops, and guided discovery help local inventory feel alive.",
  },
  {
    title: "Operational reliability",
    body: "Customers, stores, and delivery partners stay on one cleaner, backend-first flow without fake local fallbacks.",
  },
];

const accessCards = [
  {
    icon: LayoutDashboard,
    title: "Customer sign in",
    body: "For browsing stores, placing orders, and following delivery updates.",
    route: ROUTES.LOGIN_CUSTOMER,
  },
  {
    icon: Store,
    title: "Store owner sign in",
    body: "For managing products, visibility, pricing, and local order flow.",
    route: ROUTES.LOGIN_STORE,
  },
  {
    icon: Truck,
    title: "Delivery partner sign in",
    body: "For claiming ready orders, updating delivery status, and staying on route.",
    route: ROUTES.LOGIN_PARTNER,
  },
];

export default function App() {
  const navigate = useNavigate();
  const { user } = useUser();
  const { signOut } = useClerk();

  useEffect(() => {
    if (!user) {
      return;
    }

    const userRole = normalizeRole(
      localStorage.getItem(STORAGE_KEYS.USER_ROLE) || USER_ROLES.CUSTOMER
    );

    if (window.location.pathname === ROUTES.HOME) {
      navigate(getDashboardRoute(userRole));
    }
  }, [navigate, user]);

  const handleLogout = async () => {
    localStorage.removeItem(STORAGE_KEYS.USER_ROLE);
    localStorage.removeItem(STORAGE_KEYS.USER_LOCATION);
    await signOut();
    navigate(ROUTES.HOME);
  };

  return (
    <AmbientBackdrop className="min-h-screen bg-[#f5f6fa] text-[#1e1633]">
      <div className="relative mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8 safe-area-inset-top safe-area-inset-bottom">
        <motion.header
          className="premium-panel sticky top-3 z-40 flex items-center justify-between gap-4 px-4 py-3 sm:px-5"
          initial="hidden"
          animate="visible"
          variants={fadeUp}
        >
          <BlipOutWordmark />

          <nav className="hidden items-center gap-1 lg:flex">
            <a className="rounded-full px-4 py-2 text-sm text-[#6f7291] transition hover:bg-white/70 hover:text-[#1e1633]" href="#why">
              Why BlipOut
            </a>
            <a className="rounded-full px-4 py-2 text-sm text-[#6f7291] transition hover:bg-white/70 hover:text-[#1e1633]" href="#features">
              Features
            </a>
            <a className="rounded-full px-4 py-2 text-sm text-[#6f7291] transition hover:bg-white/70 hover:text-[#1e1633]" href="#roles">
              Who it is for
            </a>
            <a className="rounded-full px-4 py-2 text-sm text-[#6f7291] transition hover:bg-white/70 hover:text-[#1e1633]" href="#access">
              Access
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <SignedOut>
              <Button asChild variant="ghost" className="hidden sm:inline-flex">
                <Link to={ROUTES.LOGIN_CUSTOMER}>Sign in</Link>
              </Button>
              <Button asChild>
                <Link to={ROUTES.SIGNUP}>Create account</Link>
              </Button>
            </SignedOut>

            <SignedIn>
              <Button asChild variant="outline">
                <Link to={getDashboardRoute(normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE)))}>
                  Open dashboard
                </Link>
              </Button>
              <Button variant="ghost" onClick={handleLogout}>
                Sign out
              </Button>
            </SignedIn>

            <Button asChild variant="ghost" size="icon" className="lg:hidden">
              <a href="#access" aria-label="Jump to access options">
                <Menu className="size-4" />
              </a>
            </Button>
          </div>
        </motion.header>

        <main className="pb-16">
          <section className="grid items-start gap-10 pt-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:pt-18">
            <motion.div
              initial="hidden"
              animate="visible"
              variants={fadeUp}
              custom={0.05}
              className="max-w-3xl"
            >
              <Badge variant="outline" className="rounded-full px-4 py-1.5 text-[0.68rem] uppercase tracking-[0.24em]">
                Hyperlocal ordering and delivery coordination
              </Badge>

              <h1 className="mt-6 max-w-4xl text-balance font-display text-[3.05rem] leading-[0.98] tracking-[-0.05em] text-[#1e1633] sm:text-[4.1rem] xl:text-[4.85rem]">
                Local stores, cleaner orders, better follow-through.
              </h1>

              <p className="mt-6 max-w-2xl text-lg leading-8 text-[#6f7291]">
                {APP_NAME} helps customers discover nearby stores, place orders,
                manage payments, and follow deliveries while store owners manage
                products, pricing, and visibility from one system.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg">
                  <Link to={ROUTES.SIGNUP}>
                    Create account
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link to={ROUTES.LOGIN_STORE}>Store owner sign in</Link>
                </Button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="section-shell grid gap-4 p-4 sm:p-6"
            >
              <Card className="border-[#1e1633]/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(245,246,250,0.94))] shadow-[0_22px_54px_rgba(30,22,51,0.06)]">
                <CardContent className="p-6 sm:p-8">
                  <Badge variant="secondary" className="rounded-full px-3 py-1">
                    What you can do
                  </Badge>
                  <div className="mt-6 grid gap-4">
                    {[
                      "Browse stores active around your locality",
                      "Place orders with clear fee handling",
                      "Track deliveries and proof-backed updates",
                    ].map((item) => (
                      <div key={item} className="rounded-[1.35rem] border border-[#1e1633]/8 bg-white/82 px-4 py-4 text-sm font-medium text-[#4f5270] shadow-[0_10px_26px_rgba(30,22,51,0.04)]">
                        {item}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-white/12 bg-[linear-gradient(135deg,#1e1633_0%,#2a2147_58%,#6c5ce7_100%)] text-[#f5f6fa] shadow-[0_28px_70px_rgba(30,22,51,0.28)]">
                <CardContent className="p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/72">
                    For store owners
                  </p>
                  <h3 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-white">
                    Keep products, pricing, and visibility in sync.
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-white/82">
                    Manage the customer-facing side of your store and the operational side of your local order flow.
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          </section>

          <section id="why" className="pt-24">
            <div className="section-shell p-7 sm:p-8 lg:p-10">
              <div className="max-w-3xl">
                <Badge variant="outline" className="rounded-full px-4 py-1.5">
                  Why BlipOut
                </Badge>
                <h2 className="mt-5 text-balance font-display text-[2.6rem] leading-[1.02] tracking-[-0.05em] text-[#171b1a] sm:text-[3.3rem]">
                  Built to make local ordering easier to trust.
                </h2>
              </div>

              <div className="mt-10 grid gap-4 lg:grid-cols-3">
                {highlights.map(({ icon: Icon, title, body }, index) => (
                  <motion.div
                    key={title}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.2 }}
                    variants={fadeUp}
                    custom={index * 0.08}
                  >
                    <Card className="h-full border-[#171b1a]/8 bg-[linear-gradient(180deg,rgba(255,252,248,0.98),rgba(248,243,237,0.92))] shadow-[0_18px_42px_rgba(24,25,24,0.06)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_54px_rgba(24,25,24,0.08)]">
                      <CardContent className="p-6">
                        <div className="flex size-12 items-center justify-center rounded-2xl bg-[#efe0d2] text-[#a5633f]">
                          <Icon className="size-5" />
                        </div>
                        <h3 className="mt-5 text-2xl font-semibold tracking-[-0.04em] text-[#171b1a]">
                          {title}
                        </h3>
                        <p className="mt-4 text-sm leading-7 text-[#5f625f]">
                          {body}
                        </p>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          <section id="features" className="pt-24">
            <div className="section-shell p-7 sm:p-8 lg:p-10">
              <div className="max-w-3xl">
                <Badge variant="outline" className="rounded-full px-4 py-1.5">
                  Features
                </Badge>
                <h2 className="mt-5 text-balance font-display text-[2.6rem] leading-[1.02] tracking-[-0.05em] text-[#171b1a] sm:text-[3.3rem]">
                  A cleaner picture of what the platform already does.
                </h2>
                <p className="mt-5 max-w-2xl text-base leading-7 text-[#5f625f]">
                  BlipOut is built around nearby stores, clearer ordering, and tighter follow-through between the customer and store-owner side.
                  This page keeps the story visible without pushing extra clutter into the dashboards themselves.
                </p>
              </div>

              <div className="mt-10 grid gap-4 lg:grid-cols-2">
                {featureCards.map((feature, index) => (
                  <motion.div
                    key={feature.title}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.2 }}
                    variants={fadeUp}
                    custom={index * 0.08}
                  >
                    <Card className="h-full border-[#171b1a]/8 bg-[linear-gradient(180deg,rgba(255,252,248,0.98),rgba(248,243,237,0.92))] shadow-[0_18px_42px_rgba(24,25,24,0.06)]">
                      <CardContent className="p-7">
                        <h3 className="text-2xl font-semibold tracking-[-0.04em] text-[#171b1a]">
                          {feature.title}
                        </h3>
                        <p className="mt-4 text-sm leading-7 text-[#5f625f]">
                          {feature.body}
                        </p>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          <section id="roles" className="pt-24">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="border-[#171b1a]/8 bg-[linear-gradient(180deg,rgba(255,252,248,0.98),rgba(248,243,237,0.92))] shadow-[0_18px_42px_rgba(24,25,24,0.06)]">
                <CardContent className="p-7 sm:p-8">
                  <Badge variant="outline" className="rounded-full px-3 py-1">
                    Customer
                  </Badge>
                  <h2 className="mt-5 text-balance font-display text-[2.25rem] leading-[1.03] tracking-[-0.05em] text-[#171b1a]">
                    Find stores nearby and place local orders without the mess.
                  </h2>
                </CardContent>
              </Card>

              <Card className="border-[#171b1a]/8 bg-[linear-gradient(180deg,rgba(255,252,248,0.98),rgba(248,243,237,0.92))] shadow-[0_18px_42px_rgba(24,25,24,0.06)]">
                <CardContent className="p-7 sm:p-8">
                  <Badge variant="outline" className="rounded-full px-3 py-1">
                    Store owner
                  </Badge>
                  <h2 className="mt-5 text-balance font-display text-[2.25rem] leading-[1.03] tracking-[-0.05em] text-[#171b1a]">
                    Manage your store presence, products, and day-to-day order flow.
                  </h2>
                </CardContent>
              </Card>
            </div>
          </section>

          <section id="access" className="pt-24">
            <div className="section-shell p-7 sm:p-8 lg:p-10">
              <div className="max-w-3xl">
                <Badge variant="outline" className="rounded-full px-4 py-1.5">
                  Access
                </Badge>
                <h2 className="mt-5 text-balance font-display text-[2.6rem] leading-[1.02] tracking-[-0.05em] text-[#171b1a] sm:text-[3.3rem]">
                  Get to the right place fast.
                </h2>
              </div>

              <div className="mt-10 grid gap-4 lg:grid-cols-2">
                {accessCards.map((card, index) => {
                  const Icon = card.icon;

                  return (
                    <motion.div
                      key={card.title}
                      initial="hidden"
                      whileInView="visible"
                      viewport={{ once: true, amount: 0.2 }}
                      variants={fadeUp}
                      custom={index * 0.08}
                    >
                      <Card className="h-full border-[#171b1a]/8 bg-[linear-gradient(180deg,rgba(255,252,248,0.98),rgba(248,243,237,0.9))]">
                        <CardContent className="p-7">
                          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#efe0d2] text-[#a5633f]">
                            <Icon className="size-5" />
                          </div>
                          <h3 className="mt-5 text-3xl font-semibold tracking-[-0.04em] text-[#171b1a]">
                            {card.title}
                          </h3>
                          <p className="mt-4 text-sm leading-7 text-[#5f625f]">
                            {card.body}
                          </p>
                          <div className="mt-8">
                            <Button asChild size="lg">
                              <Link to={card.route}>
                                Continue
                                <ArrowRight className="size-4" />
                              </Link>
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </section>
        </main>

        <footer className="pb-8 pt-14 text-sm text-[#5f625f]">
          <div className="section-shell flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-[#171b1a]">{APP_NAME}</p>
              <p className="mt-1">
                Hyperlocal discovery, ordering, payments, and delivery follow-through.
              </p>
            </div>
            <div className="flex flex-wrap gap-4">
              <Link className="transition hover:text-[#171b1a]" to={ROUTES.LOGIN_CUSTOMER}>
                Customer sign in
              </Link>
              <Link className="transition hover:text-[#171b1a]" to={ROUTES.LOGIN_STORE}>
                Store sign in
              </Link>
              <Link className="transition hover:text-[#171b1a]" to={ROUTES.SIGNUP}>
                Create account
              </Link>
            </div>
          </div>
        </footer>

        <AnimatePresence>
          <SignedIn>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="fixed bottom-4 right-4 z-50 hidden max-w-sm sm:block"
            >
              <div className="premium-panel flex items-center gap-3 px-4 py-3">
                <div className="rounded-full bg-[#efe0d2] p-2 text-[#a5633f]">
                  <ShieldCheck className="size-4" />
                </div>
                <div className="text-sm">
                  <p className="font-semibold text-[#171b1a]">Signed in as {user?.fullName || "BlipOut user"}</p>
                  <p className="text-[#5f625f]">Opening the correct dashboard automatically.</p>
                </div>
              </div>
            </motion.div>
          </SignedIn>
        </AnimatePresence>
      </div>
    </AmbientBackdrop>
  );
}
