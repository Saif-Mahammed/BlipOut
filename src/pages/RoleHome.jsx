import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import {
  ArrowRight,
  BadgeIndianRupee,
  Bike,
  CheckCircle2,
  ClipboardList,
  MapPin,
  PackageCheck,
  RadioTower,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import {
  ROUTES,
  USER_ROLES,
  getCurrentProductRole,
  getDashboardRoute,
  getProductAppRoute,
  getProductHomeRoute,
  getProductLoginRoute,
  getProductSurfaceForRole,
  getProductSignupRoute,
  normalizeRole,
} from "@/lib/app-config";
import { useAuth } from "@/lib/auth-hooks";

const roleHomes = {
  [USER_ROLES.CUSTOMER]: {
    eyebrow: "Customer app",
    title: "Shop nearby stores without the whole platform in your way.",
    description:
      "Browse local stock, checkout store-wise, use wallet payments, and track each order from one customer-only surface.",
    primary: "Start shopping",
    secondary: "Create customer account",
    loginLabel: "Customer login",
    accent: "#2563eb",
    accentDark: "#0f172a",
    soft: "#e0f2fe",
    glow: "rgba(37,99,235,0.20)",
    Icon: ShoppingBag,
    previewTitle: "Customer flow",
    previewItems: ["Set address", "Browse local stores", "Track delivery"],
    stats: ["Grouped cart", "Live order status", "Wallet & disputes"],
    steps: [
      ["Find", "Search nearby stores that can serve your area."],
      ["Order", "Checkout creates clean store-wise backend orders."],
      ["Track", "Follow preparation, pickup, proof, and delivery."],
    ],
    features: [
      ["Fast discovery", "Address-aware store and product browsing.", Search],
      ["Secure checkout", "Wallet and Razorpay-backed payment paths.", ShieldCheck],
      ["Order support", "Reviews, disputes, comments, and proofs stay tied to orders.", ClipboardList],
    ],
  },
  [USER_ROLES.STORE_OWNER]: {
    eyebrow: "Store owner app",
    title: "Run your local store from a focused operations console.",
    description:
      "Manage visibility, inventory, incoming orders, status updates, wallet visibility, proofs, and customer issues without customer UI noise.",
    primary: "Open store login",
    secondary: "Create store account",
    loginLabel: "Store owner login",
    accent: "#059669",
    accentDark: "#052319",
    soft: "#dcfce7",
    glow: "rgba(5,150,105,0.20)",
    Icon: Store,
    previewTitle: "Store flow",
    previewItems: ["List products", "Accept orders", "Manage proofs"],
    stats: ["Inventory", "Store settings", "Order actions"],
    steps: [
      ["Set up", "Complete store onboarding and verification."],
      ["Sell", "Keep products, stock, pricing, and GST settings current."],
      ["Fulfil", "Move orders through the backend status workflow."],
    ],
    features: [
      ["Product control", "Inventory and availability stay store-scoped.", PackageCheck],
      ["Order desk", "Incoming orders, comments, proofs, and disputes in one place.", ClipboardList],
      ["Payout view", "Wallet visibility and settlement context for owners.", BadgeIndianRupee],
    ],
  },
  [USER_ROLES.THELA_VENDOR]: {
    eyebrow: "Small vendor app",
    title: "Go live, broadcast your stop, and sell nearby.",
    description:
      "A lighter app surface for thela and mobile vendors: live location, simple inventory, access status, and subscription-led activation.",
    primary: "Vendor login",
    secondary: "Create vendor account",
    loginLabel: "Small vendor login",
    accent: "#f97316",
    accentDark: "#251006",
    soft: "#ffedd5",
    glow: "rgba(249,115,22,0.20)",
    Icon: RadioTower,
    previewTitle: "Vendor flow",
    previewItems: ["Go live", "Show location", "Manage inventory"],
    stats: ["Live map", "Simple stock", "Subscription access"],
    steps: [
      ["Activate", "Create the vendor account and complete verification."],
      ["Broadcast", "Go live so nearby customers can find your stop."],
      ["Pause", "Stop broadcasting whenever you move or close."],
    ],
    features: [
      ["Live presence", "GPS broadcast is explicit and can be stopped anytime.", MapPin],
      ["Simple selling", "Keep the mobile catalog focused and lightweight.", ShoppingBag],
      ["Access clarity", "Subscription and activation state are separated from store workflows.", CheckCircle2],
    ],
  },
  [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: {
    eyebrow: "Delivery partner app",
    title: "A dedicated route desk for pickups and handovers.",
    description:
      "Delivery partners use BlipOut-issued credentials to claim available work, manage assigned deliveries, and complete proof-backed handovers.",
    primary: "Partner login",
    secondary: "Request partner access",
    loginLabel: "Delivery partner login",
    accent: "#7c3aed",
    accentDark: "#160a33",
    soft: "#ede9fe",
    glow: "rgba(124,58,237,0.20)",
    Icon: Truck,
    previewTitle: "Delivery flow",
    previewItems: ["Ready pickups", "Assigned routes", "Completion proof"],
    stats: ["Pickup queue", "Assigned deliveries", "Proof upload"],
    steps: [
      ["Receive access", "Operations creates rider credentials after approval."],
      ["Pick up", "View ready orders and assigned delivery work."],
      ["Complete", "Upload proof and close handovers from the partner dashboard."],
    ],
    features: [
      ["Focused queue", "Only delivery work appears on the partner surface.", Bike],
      ["Proof-first", "Pickup and delivery proof stay attached to backend orders.", PackageCheck],
      ["Ops controlled", "Public self-registration stays closed for rider safety.", ShieldCheck],
    ],
  },
};

const BLIPOUT_SURFACE_THEME = {
  wash: "#faf8ff",
};

function getRoleHome(role) {
  return roleHomes[normalizeRole(role)] || roleHomes[USER_ROLES.CUSTOMER];
}

export default function RoleHome({ role }) {
  const { tx } = useAutoTranslate();

  const normalizedRole = normalizeRole(role);
  const content = getRoleHome(normalizedRole);
  const theme = {
    accent: content.accent || "#4f46e5",
    accentDark: content.accentDark || "#131b2e",
    soft: content.soft || "#f2f3ff",
    glow: content.glow || "rgba(79,70,229,0.16)",
  };
  const productSurface = getProductSurfaceForRole(normalizedRole);
  const { isLoaded, isSignedIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const hostRole = getCurrentProductRole();
  const isProductSurface =
    hostRole === normalizedRole ||
    (productSurface?.pathBase && productSurface.pathBase !== "/" && location.pathname.startsWith(productSurface.pathBase));
  const Icon = content.Icon;
  const dashboardRoute = getDashboardRoute(normalizedRole);
  const productHomeRoute = getProductHomeRoute(normalizedRole);
  const loginRoute = getProductLoginRoute(normalizedRole);
  const signupRoute = getProductSignupRoute(normalizedRole);
  const productAppRoute = getProductAppRoute(normalizedRole);

  if (isLoaded && isSignedIn) {
    return <Navigate to={dashboardRoute} replace />;
  }

  return (
    <div
      className="min-h-screen text-[#15151f]"
      style={{
        background:
          `radial-gradient(circle at 76% 12%, ${theme.glow}, transparent 30%), radial-gradient(circle at 12% 72%, rgba(79,70,229,0.08), transparent 30%), linear-gradient(180deg, #ffffff 0%, ${BLIPOUT_SURFACE_THEME.wash} 50%, #ffffff 100%)`,
      }}
    >
      <header className="border-b border-[#15151f]/10 bg-white/88 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link to={productHomeRoute} aria-label="BlipOut home" className="flex min-w-0 items-center gap-3">
            {productSurface?.logoPath ? (
              <>
                <img
                  src={productSurface.logoPath}
                  alt={`${productSurface.product} logo`}
                  className="size-12 rounded-2xl object-cover shadow-[0_12px_28px_rgba(18,12,36,0.18)]"
                />
                <span className="hidden text-lg font-black text-[#15151f] sm:block">
                  {productSurface.product}
                </span>
              </>
            ) : (
              <BlipOutWordmark />
            )}
          </Link>
          <nav className="hidden items-center gap-2 text-sm font-bold text-[#555569] sm:flex">
            {isProductSurface ? (
              <>
                <Link className="rounded-full px-3 py-2 hover:bg-[#f1f1f5]" to={productHomeRoute}>{tx("Home")}</Link>
                <Link className="rounded-full px-3 py-2 hover:bg-[#f1f1f5]" to={loginRoute}>{tx("Login")}</Link>
                <Link className="rounded-full px-3 py-2 hover:bg-[#f1f1f5]" to={signupRoute}>{tx("Signup")}</Link>
                <Link className="rounded-full px-3 py-2 hover:bg-[#f1f1f5]" to={productAppRoute}>{tx("App")}</Link>
              </>
            ) : (
              <>
                <Link className="rounded-full px-3 py-2 hover:bg-[#f1f1f5]" to={ROUTES.CUSTOMER_HOME}>{tx("Customers")}</Link>
                <Link className="rounded-full px-3 py-2 hover:bg-[#f1f1f5]" to={ROUTES.STORE_OWNER_HOME}>{tx("Stores")}</Link>
                <Link className="rounded-full px-3 py-2 hover:bg-[#f1f1f5]" to={ROUTES.THELA_VENDOR_HOME}>{tx("Vendors")}</Link>
                <Link className="rounded-full px-3 py-2 hover:bg-[#f1f1f5]" to={ROUTES.DELIVERY_PARTNER_HOME}>{tx("Delivery")}</Link>
              </>
            )}
          </nav>
          <Link
            to={loginRoute}
            className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#15151f]/10 bg-white px-4 text-sm font-black text-[#15151f] shadow-sm"
          >
            {content.loginLabel}
          </Link>
        </div>
      </header>

      <main>
        <section className="px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-9 lg:grid-cols-[minmax(0,0.95fr)_minmax(360px,0.72fr)] lg:items-center">
            <div className="max-w-3xl">
              {productSurface?.logoPath ? (
                <div className="mb-5 flex items-center gap-4">
                  <img
                    src={productSurface.logoPath}
                    alt={`${productSurface.product} logo`}
                    className="size-20 rounded-[1.35rem] object-cover shadow-[0_18px_44px_rgba(21,21,31,0.2)]"
                  />
                  <div>
                    <p className="text-sm font-black uppercase tracking-[0.18em]" style={{ color: theme.accent }}>
                      {productSurface.app}
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#555569]">{productSurface.domain}</p>
                  </div>
                </div>
              ) : null}
              <span
                className="inline-flex rounded-full px-4 py-2 text-xs font-black uppercase tracking-[0.18em]"
                style={{ backgroundColor: theme.soft, color: theme.accent }}
              >
                {content.eyebrow}
              </span>
              <h1 className="mt-5 text-balance text-[2.5rem] font-black leading-[1.04] tracking-normal text-[#15151f] sm:text-6xl lg:text-[4rem] xl:text-[4.35rem]">
                {content.title}
              </h1>
              <p className="mt-5 max-w-2xl text-base font-semibold leading-8 text-[#555569] sm:text-lg">
                {content.description}
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link
                  to={loginRoute}
                  className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full px-7 text-base font-black text-white shadow-[0_18px_42px_rgba(21,21,31,0.18)]"
                  style={{ backgroundColor: theme.accent }}
                >
                  {content.primary}
                  <ArrowRight size={18} />
                </Link>
                <Link
                  to={signupRoute}
                  className="inline-flex min-h-14 items-center justify-center rounded-full border border-[#15151f]/12 bg-white px-7 text-base font-black text-[#15151f] shadow-sm"
                >
                  {content.secondary}
                </Link>
              </div>
            </div>

            <div
              className="overflow-hidden rounded-[2rem] border border-white/55 p-4 text-white shadow-[0_24px_70px_rgba(21,21,31,0.16)] sm:p-5"
              style={{
                background:
                  `radial-gradient(circle at 80% 12%, ${theme.accent}, transparent 34%), linear-gradient(145deg, ${theme.accentDark}, #10121d)`,
              }}
            >
              {productSurface?.logoPath ? (
                <img
                  src={productSurface.logoPath}
                  alt=""
                  className="mb-5 aspect-[4/3] w-full rounded-[1.45rem] object-cover shadow-[0_20px_52px_rgba(0,0,0,0.22)]"
                />
              ) : null}
              <div className="flex items-center gap-3">
                <span
                  className="flex size-14 items-center justify-center rounded-2xl bg-white/14 text-white ring-1 ring-white/20"
                >
                  <Icon size={27} />
                </span>
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.16em] text-white/62">
                    Dedicated surface
                  </p>
                  <h2 className="text-2xl font-black text-white">{content.previewTitle}</h2>
                </div>
              </div>
              <div className="mt-6 grid gap-3">
                {content.previewItems.map((item, index) => (
                  <div key={item} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/9 p-3">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-black"
                      style={{ color: theme.accent }}
                    >
                      {index + 1}
                    </span>
                    <span className="font-bold text-white">{item}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2">
                {content.stats.map((stat) => (
                  <div key={stat} className="rounded-2xl bg-white/12 px-3 py-4 text-center text-xs font-black leading-4 text-white">
                    {stat}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-[#15151f]/8 bg-white px-4 py-12 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-3">
            {content.steps.map(([title, body]) => (
              <article key={title} className="rounded-[1.5rem] border border-[#15151f]/8 bg-white p-5 shadow-sm">
                <h3 className="text-xl font-black text-[#15151f]">{title}</h3>
                <p className="mt-3 text-sm font-semibold leading-7 text-[#555569]">{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="px-4 py-12 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-4 lg:grid-cols-3">
            {content.features.map(([title, body, icon]) => {
              const FeatureIcon = icon;
              return (
                <article key={title} className="rounded-[1.5rem] border border-[#15151f]/8 bg-white p-5 shadow-sm">
                  <FeatureIcon style={{ color: theme.accent }} size={25} />
                  <h3 className="mt-4 text-lg font-black text-[#15151f]">{title}</h3>
                  <p className="mt-2 text-sm font-semibold leading-7 text-[#555569]">{body}</p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#15151f]/8 bg-white px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 text-sm font-semibold text-[#555569] sm:flex-row sm:items-center sm:justify-between">
          <p>{tx("BlipOut role apps share one backend workflow for orders, wallets, proofs, and support.")}</p>
          <button
            type="button"
            onClick={() => navigate(ROUTES.PLATFORM_HOME)}
            className="text-left font-black text-[#15151f] sm:text-right"
          >
            View unified platform
          </button>
        </div>
      </footer>
    </div>
  );
}
