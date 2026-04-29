import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  MapPin,
  Navigation,
  RadioTower,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Truck,
} from "lucide-react";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { ROUTES } from "@/lib/app-config";

const categories = [
  { label: "Grocery", icon: "🛍️" },
  { label: "Fruits", icon: "🍎" },
  { label: "Pharmacy", icon: "➕" },
  { label: "Household", icon: "🧴" },
];

const nearbyStores = [
  {
    name: "Green Mart",
    distance: "0.3 km",
    rating: "4.6",
    image: "linear-gradient(135deg,#205c3b,#89c86d)",
  },
  {
    name: "Fresh Basket",
    distance: "0.4 km",
    rating: "4.5",
    image: "linear-gradient(135deg,#f97316,#facc15)",
  },
  {
    name: "Daily Needs",
    distance: "0.5 km",
    rating: "4.4",
    image: "linear-gradient(135deg,#7c2d12,#f59e0b)",
  },
];

const quickActions = [
  { Icon: MapPin, title: "Nearby shops", body: "See stores around your saved address." },
  { Icon: Truck, title: "Fast delivery", body: "Track local handoffs with clarity." },
  { Icon: ShieldCheck, title: "Safe and reliable", body: "Proof, support, and secure payments." },
  { Icon: Store, title: "Support local", body: "Buy from neighbourhood businesses." },
];

const primaryActions = [
  {
    Icon: Search,
    title: "Shop nearby",
    body: "Search stores and products",
    cta: "Start",
    route: ROUTES.LOGIN_CUSTOMER,
  },
  {
    Icon: Store,
    title: "Manage store",
    body: "Products, orders, payouts",
    cta: "Open",
    route: ROUTES.LOGIN_STORE,
  },
  {
    Icon: RadioTower,
    title: "Go live",
    body: "Broadcast as Small Vendor",
    cta: "Live",
    route: ROUTES.LOGIN_THELA,
  },
  {
    Icon: Truck,
    title: "Deliver",
    body: "Pickups and proofs",
    cta: "Ride",
    route: ROUTES.LOGIN_PARTNER,
  },
];

const roleCards = [
  {
    Icon: ShoppingBag,
    title: "Shop as customer",
    body: "Search products, browse nearby stores, manage cart, and track orders.",
    cta: "Start shopping",
    route: ROUTES.LOGIN_CUSTOMER,
  },
  {
    Icon: Store,
    title: "Run your store",
    body: "List products, receive orders, and stay visible to local customers.",
    cta: "Store access",
    route: ROUTES.LOGIN_STORE,
  },
  {
    Icon: RadioTower,
    title: "Go live as Small Vendor",
    body: "Broadcast location, handle stop requests, and reach nearby regulars.",
    cta: "Small Vendor access",
    route: ROUTES.LOGIN_THELA,
  },
  {
    Icon: Truck,
    title: "Deliver locally",
    body: "Claim pickups, upload proofs, and complete delivery handoffs.",
    cta: "Rider access",
    route: ROUTES.LOGIN_PARTNER,
  },
];

function SignInMenu() {
  return (
    <div className="group relative">
      <button className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#1e1633]/10 bg-white px-4 text-sm font-bold text-[#1e1633] shadow-[0_14px_32px_rgba(30,22,51,0.08)] transition hover:border-[#6c5ce7]/30 hover:text-[#6c5ce7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#6c5ce7]/15 sm:px-5">
        Sign in
        <ArrowRight size={16} />
      </button>
      <div className="absolute right-0 z-20 hidden w-64 pt-3 group-hover:block group-focus-within:block">
        <div className="rounded-2xl border border-[#1e1633]/10 bg-white p-2 shadow-[0_24px_70px_rgba(30,22,51,0.18)]">
          {roleCards.map(({ Icon, title, route }) => (
            <Link
              key={title}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-[#2a2147] transition hover:bg-[#f5f6fa]"
              to={route}
            >
              <Icon className="text-[#6c5ce7]" size={18} />
              {title}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function PhonePreview() {
  return (
    <div className="relative mx-auto w-full max-w-[360px]">
      <div className="absolute -right-8 top-10 hidden h-72 w-36 rounded-full bg-[#6c5ce7]/18 blur-3xl sm:block" />
      <div className="relative rounded-[2.3rem] border-[10px] border-[#14101f] bg-[#fbfbff] p-4 shadow-[0_34px_90px_rgba(30,22,51,0.28)]">
        <div className="absolute left-1/2 top-2 h-6 w-28 -translate-x-1/2 rounded-full bg-[#14101f]" />
        <div className="pt-8">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-lg font-black tracking-[-0.035em] text-[#1e1633]">
                Hello, Saif
              </p>
              <p className="mt-2 text-xs font-semibold text-[#6f7291]">Delivering to</p>
              <button className="mt-0.5 inline-flex min-h-10 items-center gap-1 rounded-full pr-2 text-sm font-black text-[#1e1633]">
                Home
                <span aria-hidden="true">⌄</span>
              </button>
            </div>
            <button className="relative flex size-11 items-center justify-center rounded-full border border-[#1e1633]/10 bg-white shadow-[0_12px_28px_rgba(30,22,51,0.08)]">
              <Bell size={18} />
              <span className="absolute right-2 top-2 size-2.5 rounded-full bg-[#ef4444]" />
            </button>
          </div>

          <div className="mt-5 flex min-h-12 items-center gap-3 rounded-2xl border border-[#1e1633]/10 bg-white px-4 text-sm font-semibold text-[#9a9fbc] shadow-[0_12px_28px_rgba(30,22,51,0.06)]">
            <Search className="shrink-0 text-[#1e1633]" size={18} />
            Search products or stores
          </div>

          <div className="mt-4 overflow-hidden rounded-[1.4rem] bg-[linear-gradient(135deg,#7c3aed,#4c1d95)] p-5 text-white shadow-[0_18px_38px_rgba(108,92,231,0.28)]">
            <p className="text-2xl font-black leading-tight tracking-[-0.045em]">
              Shop Local,
              <br />
              Live Better.
            </p>
            <p className="mt-2 max-w-44 text-sm font-semibold leading-5 text-white/82">
              Support nearby stores. Get it delivered fast.
            </p>
            <div className="mt-4 flex items-end justify-between">
              <div className="flex items-center gap-2">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-white/14 text-xl">
                  🛵
                </span>
                <span className="text-xs font-bold text-white/78">Local delivery</span>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-[#5b21b6]">
                Live
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2">
            {categories.map((item) => (
              <div key={item.label} className="rounded-2xl border border-[#1e1633]/8 bg-white p-2 text-center shadow-[0_10px_24px_rgba(30,22,51,0.05)]">
                <span className="text-xl">{item.icon}</span>
                <p className="mt-1 truncate text-[0.68rem] font-bold text-[#4f5270]">
                  {item.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-center justify-between">
            <h2 className="text-base font-black tracking-[-0.03em] text-[#1e1633]">
              Nearby stores
            </h2>
            <span className="text-xs font-black text-[#6c5ce7]">See all</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {nearbyStores.map((store) => (
              <div key={store.name} className="rounded-2xl border border-[#1e1633]/8 bg-white p-2 shadow-[0_12px_26px_rgba(30,22,51,0.06)]">
                <div className="h-16 rounded-xl" style={{ background: store.image }} />
                <p className="mt-2 truncate text-xs font-black text-[#1e1633]">{store.name}</p>
                <p className="text-[0.68rem] font-semibold text-[#6f7291]">{store.distance}</p>
                <p className="mt-1 flex items-center gap-1 text-[0.68rem] font-black text-[#1e1633]">
                  <Star size={11} className="fill-[#f59e0b] text-[#f59e0b]" />
                  {store.rating}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 grid grid-cols-4 border-t border-[#1e1633]/8 pt-3 text-center text-[0.68rem] font-bold text-[#6f7291]">
            {["Home", "Orders", "Wallet", "Profile"].map((item, index) => (
              <span key={item} className={index === 0 ? "text-[#6c5ce7]" : ""}>
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <div className="min-h-screen overflow-hidden bg-[#fbfaff] font-sans text-[#1e1633]">
      <header className="sticky top-0 z-30 border-b border-[#1e1633]/8 bg-white/88 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <Link to={ROUTES.HOME} aria-label="BlipOut home">
            <BlipOutWordmark />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-bold text-[#4f5270] md:flex">
            <a className="transition hover:text-[#6c5ce7]" href="#shop">
              Shop
            </a>
            <a className="transition hover:text-[#6c5ce7]" href="#how-it-works">
              How it works
            </a>
            <a className="transition hover:text-[#6c5ce7]" href="#access">
              Access
            </a>
            <Link className="transition hover:text-[#6c5ce7]" to={ROUTES.PRIVACY}>
              Privacy
            </Link>
          </nav>
          <SignInMenu />
        </div>
      </header>

      <main>
        <section id="shop" className="relative px-4 pb-12 pt-7 sm:px-6 sm:pb-16 lg:px-8 lg:pt-12">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_78%_16%,rgba(108,92,231,0.2),transparent_30%),linear-gradient(180deg,#fff_0%,#f7f4ff_68%,#fbfaff_100%)]" />
          <div className="mx-auto grid w-full max-w-7xl items-center gap-9 lg:grid-cols-[0.92fr_1.08fr]">
            <div className="w-full min-w-0 max-w-[calc(100vw-2rem)] sm:max-w-3xl">
              <p className="mb-4 inline-flex text-xl font-black italic tracking-[-0.035em] text-[#1e1633] sm:text-2xl">
                Shop Local, <span className="ml-1 text-[#5b21d6]">Live better.</span>
              </p>
              <h1 className="max-w-[calc(100vw-2rem)] text-balance text-[2.35rem] font-black leading-[1.04] tracking-[-0.05em] text-[#1e1633] sm:max-w-none sm:text-6xl sm:tracking-[-0.055em] lg:text-7xl">
                Your local stores,
                <span className="block text-[#5b21d6]">delivered fast.</span>
              </h1>
              <p className="mt-5 max-w-[21rem] text-base font-semibold leading-7 text-[#4f5270] sm:max-w-[36rem] sm:text-xl sm:leading-8">
                Shop, sell, go live, or deliver from one clear app. Start
                exactly where you need to go.
              </p>

              <div className="mt-7 flex w-full max-w-full gap-3 overflow-x-auto pb-2 sm:grid sm:max-w-2xl sm:grid-cols-4 sm:overflow-visible sm:pb-0">
                {primaryActions.map(({ Icon, title, body, cta, route }) => (
                  <Link
                    key={title}
                    className="group min-w-[154px] rounded-[1.35rem] border border-[#1e1633]/8 bg-white p-3 shadow-[0_16px_38px_rgba(30,22,51,0.08)] transition hover:-translate-y-0.5 hover:border-[#6c5ce7]/30 hover:shadow-[0_24px_54px_rgba(30,22,51,0.12)] sm:min-w-0"
                    to={route}
                  >
                    <span className="flex size-11 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#8b5cf6,#4c1d95)] text-white">
                      <Icon size={20} />
                    </span>
                    <strong className="mt-3 block text-sm leading-5 text-[#1e1633]">
                      {title}
                    </strong>
                    <span className="mt-1 block text-xs font-semibold leading-4 text-[#6f7291] sm:min-h-8">
                      {body}
                    </span>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-black text-[#6c5ce7]">
                      {cta}
                      <ArrowRight className="transition group-hover:translate-x-0.5" size={13} />
                    </span>
                  </Link>
                ))}
              </div>

              <div className="mt-7 max-w-xl rounded-[1.6rem] border border-[#1e1633]/10 bg-white p-2 shadow-[0_22px_60px_rgba(30,22,51,0.1)]">
                <div className="flex min-h-14 items-center gap-3 rounded-[1.2rem] bg-[#f6f4ff] px-4">
                  <Search className="text-[#6c5ce7]" size={20} />
                  <span className="flex-1 text-sm font-bold text-[#8a8fab]">
                    Search groceries, medicines, stores...
                  </span>
                  <Link
                    className="hidden min-h-10 items-center rounded-full bg-[#6c5ce7] px-4 text-sm font-black text-white sm:inline-flex"
                    to={ROUTES.LOGIN_CUSTOMER}
                  >
                    Search
                  </Link>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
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
                  I own a store
                </Link>
              </div>

              <div className="mt-8 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
                {quickActions.map(({ Icon, title }) => (
                  <div key={title} className="rounded-2xl bg-white p-4 text-center shadow-[0_14px_34px_rgba(30,22,51,0.07)]">
                    <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#8b5cf6,#4c1d95)] text-white">
                      <Icon size={22} />
                    </span>
                    <p className="mt-3 text-sm font-black leading-5 text-[#1e1633]">{title}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative lg:pl-6">
              <div className="absolute right-[-22%] top-8 hidden h-[520px] w-[420px] rounded-l-[5rem] bg-[linear-gradient(135deg,#7c3aed,#3b0764)] lg:block" />
              <div className="relative grid gap-5 lg:grid-cols-[0.72fr_1fr] lg:items-end">
                <div className="hidden rounded-[2rem] bg-white/82 p-5 shadow-[0_24px_70px_rgba(30,22,51,0.12)] backdrop-blur lg:block">
                  <div className="rounded-[1.5rem] bg-[linear-gradient(180deg,#f5f0ff,#fff)] p-5">
                    <Store className="text-[#6c5ce7]" size={32} />
                    <h2 className="mt-5 text-2xl font-black tracking-[-0.04em]">
                      Local stores first.
                    </h2>
                    <p className="mt-2 text-sm font-semibold leading-6 text-[#6f7291]">
                      Clean browsing, fast cart access, and order tracking
                      without extra noise.
                    </p>
                    <div className="mt-5 space-y-2">
                      {["Fresh products", "Nearby sellers", "Live support"].map((item) => (
                        <div key={item} className="flex items-center gap-2 text-sm font-bold text-[#2a2147]">
                          <CheckMark />
                          {item}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <PhonePreview />
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-y border-[#1e1633]/8 bg-white px-4 py-12 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.82fr_1.18fr] lg:items-center">
            <div>
              <h2 className="text-3xl font-black tracking-[-0.045em] text-[#1e1633] sm:text-4xl">
                Open BlipOut and move straight into the right workflow.
              </h2>
              <p className="mt-3 text-base font-medium leading-7 text-[#5e627d]">
                Customers shop, store owners manage, Small Vendors go live, and
                riders handle deliveries without digging through the wrong UI.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { Icon: Search, title: "Customer", body: "Search, cart, checkout, track." },
                { Icon: Store, title: "Store owner", body: "Products, orders, visibility." },
                { Icon: RadioTower, title: "Small Vendor", body: "Go live, stop requests, local reach." },
                { Icon: Navigation, title: "Rider", body: "Pickups, proofs, completion." },
              ].map(({ Icon, title, body }) => (
                <article key={title} className="rounded-2xl border border-[#1e1633]/8 bg-[#f9f9fd] p-5 shadow-[0_16px_42px_rgba(30,22,51,0.06)]">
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
                  One simple entry for every role.
                </h2>
                <p className="mt-3 max-w-2xl text-base font-medium leading-7 text-[#5e627d]">
                  Customers get shopping first. Stores, Small Vendors, and riders get
                  their own focused dashboards after sign in.
                </p>
              </div>
            </div>

            <div className="mt-8 grid gap-4 lg:grid-cols-4">
              {roleCards.map(({ Icon, title, body, cta, route }) => (
                <article
                  key={title}
                  className="group flex min-h-[250px] flex-col rounded-2xl border border-[#1e1633]/8 bg-white p-5 shadow-[0_18px_48px_rgba(30,22,51,0.07)] transition hover:-translate-y-1 hover:shadow-[0_28px_68px_rgba(30,22,51,0.12)]"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-[#f3f0ff] text-[#6c5ce7]">
                      <Icon size={23} />
                    </div>
                    <ArrowRight className="text-[#a0a4b8] transition group-hover:translate-x-1 group-hover:text-[#6c5ce7]" size={19} />
                  </div>
                  <h3 className="mt-6 text-xl font-black tracking-[-0.035em] text-[#1e1633]">{title}</h3>
                  <p className="mt-3 flex-1 text-sm font-medium leading-7 text-[#5e627d]">{body}</p>
                  <Link
                    className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-[#1e1633] px-4 text-sm font-black shadow-[0_14px_34px_rgba(30,22,51,0.16)] transition hover:bg-[#6c5ce7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#6c5ce7]/20"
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

        <section className="bg-[#1e1633] px-4 py-10 text-white sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-black tracking-[-0.04em]">
                Choose local. Create impact.
              </h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-white/72">
                Stronger neighbourhoods, happier communities, simpler shopping.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Lightning", "delivery"],
                ["Secure", "payments"],
                ["24/7", "support"],
                ["Best deals", "nearby"],
              ].map(([top, bottom]) => (
                <div key={top} className="rounded-2xl bg-white/8 px-4 py-3 text-sm font-bold">
                  <p>{top}</p>
                  <p className="text-white/60">{bottom}</p>
                </div>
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
            <Link className="hover:text-[#6c5ce7]" to={ROUTES.DELETE_ACCOUNT}>Delete Account</Link>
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

function CheckMark() {
  return (
    <span className="flex size-5 items-center justify-center rounded-full bg-[#6c5ce7] text-[0.66rem] font-black text-white">
      ✓
    </span>
  );
}
