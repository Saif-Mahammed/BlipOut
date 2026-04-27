import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/app-config";

const roleCards = [
  {
    emoji: "🛒",
    title: "Customer",
    body: "Shop daily essentials from stores around you.",
    cta: "Start Shopping",
    route: ROUTES.LOGIN_CUSTOMER,
  },
  {
    emoji: "🏪",
    title: "Store Owner",
    body: "List products and manage local orders.",
    cta: "List Your Store",
    route: ROUTES.LOGIN_STORE,
  },
  {
    emoji: "🛺",
    title: "Thela Vendor",
    body: "Go live and reach nearby followers.",
    cta: "Thela Sign In",
    route: ROUTES.LOGIN_THELA,
  },
  {
    emoji: "🛵",
    title: "Delivery Partner",
    body: "Join as Rider - apply through our team.",
    cta: "Rider Access",
    route: ROUTES.LOGIN_PARTNER,
  },
];

export default function App() {
  return (
    <div className="min-h-screen bg-[#f5f6fa] font-sans text-[#1e1633]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Link to={ROUTES.HOME} className="text-2xl font-bold text-[#6c5ce7]">
          BlipOut
        </Link>
        <div className="group relative">
          <button className="min-h-12 rounded-full bg-white px-5 font-semibold shadow-sm">
            Sign In
          </button>
          <div className="absolute right-0 z-10 hidden w-56 rounded-lg border border-[#1e1633]/10 bg-white p-2 shadow-xl group-hover:block">
            <Link className="block rounded-md px-3 py-3 hover:bg-[#f1eeff]" to={ROUTES.LOGIN_CUSTOMER}>Customer</Link>
            <Link className="block rounded-md px-3 py-3 hover:bg-[#f1eeff]" to={ROUTES.LOGIN_STORE}>Store Owner</Link>
            <Link className="block rounded-md px-3 py-3 hover:bg-[#f1eeff]" to={ROUTES.LOGIN_THELA}>Thela Vendor</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="bg-[linear-gradient(135deg,#6c5ce7_0%,#a29bfe_50%,#f39c12_100%)] px-4 py-20 text-white sm:py-24">
          <div className="mx-auto max-w-6xl">
            <h1 className="max-w-3xl text-5xl font-bold leading-tight sm:text-7xl">
              Your neighbourhood, at your door.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-white/90">
              Shop from local stores near you. Real people. Real products. Delivered in minutes.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link className="min-h-12 rounded-full bg-white px-6 py-3 text-center font-bold text-[#6c5ce7]" to={ROUTES.LOGIN_CUSTOMER}>
                Start Shopping →
              </Link>
              <Link className="min-h-12 rounded-full border border-white px-6 py-3 text-center font-bold text-white" to={ROUTES.LOGIN_STORE}>
                List Your Store
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14">
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ["📍", "Find nearby stores", "See shops currently serving your area."],
              ["🛒", "Add to cart", "Choose products from one local store at a time."],
              ["⚡", "Get it delivered", "Follow the order from acceptance to handoff."],
            ].map(([emoji, title, body]) => (
              <article key={title} className="rounded-lg bg-white p-6 shadow-sm">
                <div className="text-3xl">{emoji}</div>
                <h2 className="mt-4 text-xl font-bold">{title}</h2>
                <p className="mt-2 text-[#6f7291]">{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-14">
          <h2 className="text-3xl font-bold">What brings you here?</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-4">
            {roleCards.map((card) => (
              <article key={card.title} className="rounded-lg border border-[#1e1633]/10 bg-white p-5">
                <div className="text-3xl">{card.emoji}</div>
                <h3 className="mt-4 text-lg font-bold">{card.title}</h3>
                <p className="mt-2 min-h-12 text-sm text-[#6f7291]">{card.body}</p>
                <Link className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#6c5ce7] px-4 text-sm font-bold text-white" to={card.route}>
                  {card.cta}
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="bg-white px-4 py-5">
          <div className="mx-auto grid max-w-6xl gap-3 text-sm font-semibold text-[#4f5270] md:grid-cols-3">
            <div>🔒 Secured by Razorpay</div>
            <div>📦 Transparent delivery fees for stores</div>
            <div>🛺 Live Thela tracking nearby</div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-[#6f7291] md:flex-row md:items-center md:justify-between">
        <p>© 2026 BlipOut</p>
        <nav className="flex flex-wrap gap-4">
          <Link to={ROUTES.PRIVACY}>Privacy Policy</Link>
          <Link to={ROUTES.TERMS_CUSTOMER}>Customer T&C</Link>
          <Link to={ROUTES.TERMS_STORE}>Store Owner T&C</Link>
          <Link to={ROUTES.TERMS_THELA}>Thela Vendor T&C</Link>
          <Link to={ROUTES.TERMS_PARTNER}>Delivery Partner T&C</Link>
        </nav>
      </footer>
    </div>
  );
}
