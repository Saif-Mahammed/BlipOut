import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Gift,
  Menu,
  MapPin,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Store,
  Truck,
  Zap,
  X,
} from "lucide-react";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  getDashboardRoute,
  getHomeRoute,
  normalizeRole,
} from "@/lib/app-config";
import { getPublicAnnouncements, getPublicConfig } from "@/lib/api";
import { useAuth } from "@/lib/auth-hooks";
import { useUser } from "@/lib/auth-hooks";

const categories = [
  { label: "Grocery", Icon: ShoppingBag },
  { label: "Fresh", Icon: Store },
  { label: "Health", Icon: ShieldCheck },
  { label: "Home", Icon: Store },
];

const previewStores = ["Open stores", "Live stock", "Order status"];

function PhonePreview() {
  return (
    <div className="relative mx-auto w-full max-w-[292px] sm:max-w-[318px] lg:ml-auto">
      <div className="absolute -inset-5 rounded-[2.8rem] bg-[linear-gradient(145deg,#ffffff_0%,#f4f2ff_48%,#e2e7ff_100%)] shadow-[0_30px_90px_rgba(79,70,229,0.18)]" />
      <div className="absolute -right-7 top-16 hidden h-60 w-28 rounded-full bg-[#4f46e5]/20 blur-3xl sm:block" />
      <div className="relative rounded-[1.85rem] border-[7px] border-[#14101f] bg-[#ffffff] p-3 shadow-[0_24px_66px_rgba(30,22,51,0.26)] sm:rounded-[2.1rem] sm:border-[8px] sm:p-3.5">
        <div className="absolute left-1/2 top-2 h-4 w-20 -translate-x-1/2 rounded-full bg-[#14101f] sm:h-5 sm:w-24" />
        <div className="pt-6 sm:pt-7">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-base font-bold text-[#131b2e]">Hello there</p>
              <p className="mt-1.5 text-[0.68rem] font-semibold text-[#464555]">Delivering to</p>
              <button className="mt-0.5 inline-flex min-h-8 items-center gap-1 rounded-full pr-2 text-xs font-black text-[#131b2e]">
                Home <span aria-hidden="true">⌄</span>
              </button>
            </div>
            <button className="relative flex size-9 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white shadow-[0_12px_28px_rgba(30,22,51,0.08)]">
              <Bell size={16} />
              <span className="absolute right-2 top-2 size-2.5 rounded-full bg-[#ef4444]" />
            </button>
          </div>
          <div className="mt-4 flex min-h-11 items-center gap-3 rounded-2xl border border-[#131b2e]/10 bg-white px-3.5 text-xs font-semibold text-[#9a9fbc] shadow-[0_12px_28px_rgba(30,22,51,0.06)]">
            <Search className="shrink-0 text-[#131b2e]" size={17} />
            Search products or stores
          </div>
          <div className="mt-3 overflow-hidden rounded-[1.25rem] bg-[linear-gradient(135deg,#6d5dfc,#5b21b6)] p-4 text-white shadow-[0_18px_38px_rgba(108,92,231,0.24)]">
            <p className="text-xl font-bold leading-tight">Shop Local,<br />Live Better.</p>
            <p className="mt-2 max-w-44 text-xs font-semibold leading-5 text-white/82">
              Support nearby stores. Get it delivered fast.
            </p>
            <div className="mt-3 flex items-end justify-between">
              <div className="flex items-center gap-2">
                <span className="flex size-9 items-center justify-center rounded-2xl bg-white/14">
                  <Truck size={17} />
                </span>
                <span className="text-xs font-bold text-white/78">Local delivery</span>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-[#5b21b6]">Live</span>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {categories.map(({ Icon, label }) => (
              <div key={label} className="rounded-2xl border border-[#131b2e]/8 bg-white p-1.5 text-center shadow-[0_10px_24px_rgba(30,22,51,0.05)]">
                <span className="mx-auto flex size-7 items-center justify-center rounded-xl bg-[#f4f1ff] text-[#4f46e5]">
                  <Icon size={14} />
                </span>
                <p className="mt-1 truncate text-[0.68rem] font-bold text-[#464555]">{label}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#131b2e]">Store discovery</h2>
            <span className="text-xs font-black text-[#4f46e5]">Live</span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {previewStores.map((item) => (
              <div key={item} className="rounded-2xl border border-[#131b2e]/8 bg-white p-1.5 shadow-[0_12px_26px_rgba(30,22,51,0.06)]">
                <div className="flex h-12 items-center justify-center rounded-xl bg-[#e2e7ff] text-[#4f46e5]">
                  <CheckCircle2 size={19} />
                </div>
                <p className="mt-2 text-center text-[0.68rem] font-black leading-4 text-[#131b2e]">{item}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-4 border-t border-[#131b2e]/8 pt-3 text-center text-[0.68rem] font-bold text-[#464555]">
            {["Home", "Orders", "Wallet", "Profile"].map((item, index) => (
              <span key={item} className={index === 0 ? "text-[#4f46e5]" : ""}>{item}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const platformFacts = [
  { title: "Shop what is nearby", body: "Enter your address and browse local stores that can serve your area, with products organized for quick everyday ordering." },
  { title: "Pay securely", body: "Use wallet or card payments through the app, with order totals shown clearly before you confirm checkout." },
  { title: "Track each order", body: "Follow order progress from placement to delivery, including store updates, rider handoff, and delivery proof where needed." },
  { title: "Get help when needed", body: "Raise support requests or disputes from the app so the BlipOut team can review the order and help resolve issues." },
];

const howItWorks = [
  {
    title: "Set your location",
    body: "Enter your address or use device location. BlipOut uses your service area to show local stores that can actually handle nearby orders.",
    Icon: MapPin,
  },
  {
    title: "Browse and order",
    body: "Browse products from nearby stores, add items to cart, review the final total, and place your order with a clean checkout flow.",
    Icon: ShoppingBag,
  },
  {
    title: "Track to your door",
    body: "Follow order status from confirmation through preparation, pickup, handover proof, and delivery completion when a rider is assigned.",
    Icon: Truck,
  },
];

const roleCards = [
  {
    role: "Customer",
    Icon: ShoppingBag,
    cta: "Get started",
    to: ROUTES.CUSTOMER_HOME,
    color: "bg-[#4f46e5]",
    lightColor: "bg-[#eeeaff]",
    benefits: [
      "Discover active stores based on your saved address",
      "Use grouped cart checkout for clean store-wise orders",
      "Track wallet, order status, comments, disputes, and proofs",
    ],
  },
  {
    role: "Store Owner",
    Icon: Store,
    cta: "List your store",
    to: ROUTES.STORE_OWNER_HOME,
    color: "bg-[#7c43ab]",
    lightColor: "bg-[#f3e8ff]",
    benefits: [
      "Submit store details, location, hours, and product inventory",
      "Manage incoming orders, status progression, proofs, and disputes",
      "Use practical settings, inventory updates, and support tools",
    ],
  },
  {
    role: "Delivery Partner",
    Icon: Truck,
    cta: "Sign in",
    to: ROUTES.DELIVERY_PARTNER_HOME,
    color: "bg-[#0ea5e9]",
    lightColor: "bg-[#e0f2fe]",
    benefits: [
      "Sign in only with credentials issued by BlipOut",
      "View available, assigned, and completed delivery scopes",
      "Upload pickup and handover proof before completing work",
    ],
  },
  {
    role: "Street Vendor / Thela",
    Icon: MapPin,
    cta: "Get started",
    to: ROUTES.THELA_VENDOR_HOME,
    color: "bg-[#059669]",
    lightColor: "bg-[#d1fae5]",
    benefits: [
      "Broadcast live location where the vendor workflow is enabled",
      "Manage simple inventory and stop requests from one dashboard",
      "Renew access through the existing Razorpay-backed subscription flow",
    ],
  },
];

const trustPoints = [
  {
    title: "Private by default",
    body: "BlipOut only asks for details needed to run orders, delivery, payments, account access, and support.",
    Icon: ShieldCheck,
    accent: "#4f46e5",
    bg: "#eeeaff",
  },
  {
    title: "Real local workflows",
    body: "Customers, store owners, delivery partners, and street vendors each get a workflow matched to how they use the platform.",
    Icon: Store,
    accent: "#7c43ab",
    bg: "#f3e8ff",
  },
  {
    title: "Human support",
    body: "When an order needs attention, support and dispute tools keep the conversation connected to the right order.",
    Icon: CheckCircle2,
    accent: "#059669",
    bg: "#d1fae5",
  },
];

const faqs = [
  ["Which cities does BlipOut operate in?", "BlipOut is currently launching in select neighbourhoods. Enter your address to check if local stores are active near you."],
  ["Is there a delivery fee?", "Delivery fees are calculated based on distance, starting from ₹0.50 per 150m and capped at ₹15. The exact fee is shown before you confirm your order."],
  ["How do I pay?", "You can pay via the BlipOut wallet (top up once, order many times) or directly by card via Razorpay. Both are fully secure."],
  ["How long does delivery take?", "Delivery time depends on store preparation, rider availability, distance, traffic, and service coverage. The order screen shows live status as the order moves."],
  ["Is BlipOut safe to use?", "All payments are secured by Razorpay. Order proofs are uploaded by delivery partners. Our support team is available for any issues."],
  ["How do store owners get paid?", "Store earnings are settled directly to your linked bank account. Wallet transactions are near-instant; card settlements follow standard payout cycles."],
];

const workflowNotes = [
  { tag: "Customer", title: "Save your address, browse local stores, pay securely, and track your order in one place." },
  { tag: "Store", title: "List products, manage incoming orders, and keep customers updated from your dashboard." },
  { tag: "Rider", title: "Delivery partners use BlipOut-issued credentials to manage assigned deliveries." },
];

const launchOffer = {
  starts: "15/05/2026",
  ends: "15/06/2026",
  endsAt: Date.UTC(2026, 5, 15, 18, 29, 59, 999),
  storePrice: "₹499/month",
  vendorPrice: "₹99/month",
};

const platformStats = [
  { label: "Store onboarding", value: "Free*", note: "for early partners" },
  { label: "Delivery fee cap", value: "₹15", note: "distance-based" },
  { label: "Payment security", value: "Razorpay", note: "PCI-DSS compliant" },
  { label: "Order tracking", value: "Live", note: "step-by-step status" },
];

function isFreeMonthOfferActive(platformConfig = null) {
  if (Date.now() > launchOffer.endsAt) return false;
  if (platformConfig === null) return true;
  return (
    platformConfig.free_month_is_back_enabled === true ||
    platformConfig.store_first_working_month_free_enabled === true ||
    platformConfig.thela_first_working_month_free_enabled === true
  );
}

function FadeUp({ children, delay = 0, className = "" }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function PwaInstallPrompt() {
  const promptRef = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (localStorage.getItem("blipout_pwa_install_dismissed") === "true") return undefined;
    const onBeforeInstallPrompt = (event) => {
      event.preventDefault();
      promptRef.current = event;
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  }, []);

  const dismiss = () => {
    localStorage.setItem("blipout_pwa_install_dismissed", "true");
    setVisible(false);
  };

  const install = async () => {
    if (!promptRef.current) return;
    await promptRef.current.prompt();
    promptRef.current = null;
    dismiss();
  };

  if (!visible) return null;

  return (
    <motion.div
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 80, opacity: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[#131b2e]/8 bg-white/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 shadow-[0_-18px_44px_rgba(30,22,51,0.14)] backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center gap-3">
        <img src="/blipout-logo-mark.jpg" alt="BlipOut" className="size-10 rounded-xl object-cover" />
        <p className="flex-1 text-sm font-bold leading-5 text-[#131b2e]">Add to home screen for the best experience</p>
        <button type="button" onClick={install} className="rounded-full bg-[#4f46e5] px-4 py-2 text-xs font-black text-white">Install</button>
        <button type="button" onClick={dismiss} aria-label="Dismiss" className="flex size-9 items-center justify-center rounded-full text-[#464555] hover:bg-[#e2e7ff]">
          <X size={17} />
        </button>
      </div>
    </motion.div>
  );
}

function LaunchOfferBanner() {
  return (
    <FadeUp>
      <Link
        to={ROUTES.SIGNUP}
        className="group relative grid w-full min-w-0 grid-cols-[auto_1fr] items-center gap-3 overflow-hidden rounded-[1.25rem] border border-[#4f46e5]/18 bg-white/90 px-3.5 py-3 shadow-[0_14px_42px_rgba(79,70,229,0.1)] ring-1 ring-white/70 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-[#4f46e5]/42 hover:shadow-[0_20px_54px_rgba(79,70,229,0.16)] sm:grid-cols-[auto_1fr_auto] sm:px-4 sm:py-3"
      >
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#06b6d4,#4f46e5,#7c43ab)]" />
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#e2dfff] text-[#4f46e5] shadow-inner transition group-hover:bg-[#4f46e5] group-hover:text-white">
          <Gift size={22} />
        </span>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="inline-flex max-w-full rounded-full bg-[#4f46e5] px-2.5 py-1 text-[0.58rem] font-black uppercase tracking-[0.12em] text-white">
            Launch offer live
          </span>
          <span className="mt-1.5 block text-base font-black leading-5 text-[#131b2e] sm:text-lg">
            First working month free
          </span>
          <span className="mt-1 block text-xs font-semibold leading-5 text-[#464555] sm:text-sm">
            Stores and street vendors activate free. Customers stay free.
          </span>
        </span>
        <span className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:justify-end">
          <span className="rounded-full border border-[#4f46e5]/15 bg-[#f4f2ff] px-2.5 py-1 text-[0.68rem] font-black text-[#3525cd]">
            {launchOffer.starts} – {launchOffer.ends}
          </span>
          <span className="rounded-full bg-[#131b2e] px-2.5 py-1 text-[0.68rem] font-black text-white">
            Free onboarding
          </span>
        </span>
      </Link>
    </FadeUp>
  );
}

function CheckMark() {
  return (
    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#4f46e5]/10">
      <CheckCircle2 size={13} className="text-[#4f46e5]" />
    </span>
  );
}

function FooterLinks({ title, links }) {
  return (
    <nav className="grid gap-2.5">
      <h3 className="text-[0.7rem] font-black uppercase tracking-[0.18em] text-[#131b2e]">{title}</h3>
      {links.map(([label, to]) => (
        to.startsWith("mailto:") || to.startsWith("tel:") ? (
          <a key={label} className="text-sm text-[#464555] transition hover:text-[#4f46e5]" href={to}>{label}</a>
        ) : (
          <Link key={label} className="text-sm text-[#464555] transition hover:text-[#4f46e5]" to={to}>{label}</Link>
        )
      ))}
    </nav>
  );
}

export default function App() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("shop");
  const [platformConfig, setPlatformConfig] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const heroRef = useRef(null);
  const { scrollY } = useScroll();
  const headerBg = useTransform(scrollY, [0, 60], ["rgba(255,255,255,0.6)", "rgba(255,255,255,0.95)"]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    const role = normalizeRole(user?.role || localStorage.getItem(STORAGE_KEYS.USER_ROLE));
    const dashboardRoute = getDashboardRoute(role);
    if (location.pathname !== dashboardRoute) {
      navigate(dashboardRoute, { replace: true });
    }
  }, [isLoaded, isSignedIn, location.pathname, navigate, user]);

  useEffect(() => {
    const sections = ["shop", "how-it-works"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.find((entry) => entry.isIntersecting);
      if (visible?.target?.id) setActiveSection(visible.target.id);
    }, { rootMargin: "-30% 0px -58% 0px", threshold: 0.1 });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([getPublicConfig(), getPublicAnnouncements()])
      .then(([configResult, announcementResult]) => {
        if (!alive) return;
        if (configResult.status === "fulfilled") {
          setPlatformConfig(configResult.value?.data?.platformConfig || {});
        }
        if (announcementResult.status === "fulfilled") {
          setAnnouncements(Array.isArray(announcementResult.value?.data) ? announcementResult.value.data : []);
        }
      })
      .catch(() => { if (alive) setPlatformConfig(null); });
    return () => { alive = false; };
  }, []);

  const shoppingRoute = isSignedIn ? ROUTES.USER_DASHBOARD : ROUTES.LOGIN_CUSTOMER;
  const freeMonthOfferActive = isFreeMonthOfferActive(platformConfig);
  const grievanceOfficerName = platformConfig?.grievance_officer_name || "BlipOut Grievance Officer";
  const grievanceOfficerEmail = platformConfig?.grievance_officer_email || "contact@blipout.com";

  const navClass = (id) =>
    `rounded-full px-3.5 py-1.5 text-sm font-bold transition-all hover:bg-[#f0eeff] hover:text-[#4f46e5] ${
      activeSection === id ? "bg-[#e2dfff] text-[#3525cd]" : "text-[#464555]"
    }`;
  const closeMobile = () => setMobileOpen(false);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#faf8ff] font-sans text-[#131b2e] safe-area-inset-top safe-area-inset-bottom">

      {/* ── Header ───────────────────────────────────────── */}
      <motion.header
        className="sticky top-0 z-30 border-b border-[#c7c4d8]/40 shadow-[0_8px_24px_rgba(79,70,229,0.06)] backdrop-blur-xl"
        style={{ backgroundColor: headerBg }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6 lg:px-8">
          <Link to={ROUTES.HOME} aria-label="BlipOut home">
            <BlipOutWordmark
              markClassName="size-10 rounded-xl shadow-[0_12px_28px_rgba(18,12,36,0.24)]"
              textClassName="text-[1.45rem] sm:text-[1.58rem]"
            />
          </Link>
          <nav className="hidden items-center gap-0.5 rounded-full border border-[#c7c4d8]/50 bg-white/70 p-1 shadow-sm md:flex" aria-label="Main navigation">
            <a className={navClass("shop")} href="#shop" aria-current={activeSection === "shop" ? "page" : undefined}>Shop</a>
            <a className={navClass("how-it-works")} href="#how-it-works" aria-current={activeSection === "how-it-works" ? "page" : undefined}>How it works</a>
            <Link className="rounded-full px-3.5 py-1.5 text-sm font-bold text-[#464555] transition hover:bg-[#f0eeff] hover:text-[#4f46e5]" to={ROUTES.PRIVACY}>Privacy</Link>
          </nav>
          <div className="hidden items-center gap-2.5 md:flex">
            <Link className="rounded-full px-4 py-2 text-sm font-bold text-[#131b2e] transition hover:bg-[#f0eeff] hover:text-[#4f46e5]" to={ROUTES.LOGIN_CUSTOMER}>Log in</Link>
            <Link
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#4f46e5] px-5 text-sm font-black text-white shadow-[0_8px_20px_rgba(79,70,229,0.28)] transition hover:bg-[#3d35c7] hover:shadow-[0_12px_28px_rgba(79,70,229,0.36)] active:scale-[0.97]"
              to={shoppingRoute}
            >
              Start Shopping
              <ArrowRight size={15} />
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex size-11 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white text-[#131b2e] shadow-sm transition hover:border-[#4f46e5]/30 md:hidden"
            aria-label="Open navigation"
          >
            <Menu size={21} />
          </button>
        </div>
      </motion.header>

      {/* ── Mobile nav sheet ─────────────────────────────── */}
      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            className="fixed inset-0 z-[140] flex items-end bg-[#131b2e]/40 px-3 pb-3 pt-16 backdrop-blur-sm md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeMobile}
          >
            <motion.nav
              className="safe-area-inset-bottom w-full overflow-hidden rounded-[1.75rem] border border-white/60 bg-white shadow-[0_28px_80px_rgba(30,22,51,0.22)]"
              initial={{ y: 42, scale: 0.98 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 42, scale: 0.98 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              aria-label="Mobile navigation"
            >
              <div className="flex items-center justify-between border-b border-[#131b2e]/8 px-4 py-3">
                <BlipOutWordmark className="scale-90 origin-left" />
                <button type="button" onClick={closeMobile} aria-label="Close navigation" className="flex size-10 items-center justify-center rounded-full bg-[#f0eeff] text-[#4f46e5]">
                  <X size={19} />
                </button>
              </div>
              <div className="grid gap-3 px-4 py-4">
                <Link
                  onClick={closeMobile}
                  to={shoppingRoute}
                  className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#4f46e5] px-5 text-base font-black text-white shadow-[0_16px_36px_rgba(79,70,229,0.3)]"
                >
                  Start Shopping <ArrowRight size={17} />
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Shop", sub: "Browse nearby", href: "#shop", Icon: Search },
                    { label: "How it works", sub: "Simple steps", href: "#how-it-works", Icon: CheckCircle2 },
                  ].map(({ label, sub, href, Icon }) => (
                    <a key={label} onClick={closeMobile} href={href} className="rounded-2xl border border-[#131b2e]/8 bg-[#faf8ff] p-3 text-left">
                      <Icon className="text-[#4f46e5]" size={18} />
                      <span className="mt-2 block text-sm font-black text-[#131b2e]">{label}</span>
                      <span className="block text-xs font-semibold text-[#464555]">{sub}</span>
                    </a>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link onClick={closeMobile} to={ROUTES.LOGIN_CUSTOMER} className="flex min-h-11 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white px-4 text-sm font-bold text-[#131b2e]">
                    Log in
                  </Link>
                  <Link onClick={closeMobile} to={ROUTES.SIGNUP} className="flex min-h-11 items-center justify-center rounded-full bg-[#131b2e] px-4 text-sm font-bold text-white">
                    Sign up
                  </Link>
                </div>
                <Link onClick={closeMobile} to={ROUTES.PRIVACY} className="text-center text-xs font-bold text-[#464555]">
                  Privacy policy
                </Link>
              </div>
            </motion.nav>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <main id="main-content">

        {/* ── Announcements banner ─────────────────────────── */}
        {announcements.length ? (
          <section className="border-b border-[#4f46e5]/15 bg-[#e2e7ff] px-4 py-3">
            <div className="mx-auto flex max-w-7xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-center sm:gap-3">
              <span className="text-sm font-black uppercase tracking-[0.16em] text-[#4f46e5]">
                {announcements[0].title}
              </span>
              <span className="text-sm font-semibold text-[#464555]">
                {announcements[0].body}
              </span>
            </div>
          </section>
        ) : null}

        {/* ── Launch offer banner ──────────────────────────── */}
        {freeMonthOfferActive ? (
          <section className="relative z-10 border-b border-[#4f46e5]/10 bg-[#faf8ff]/86 px-4 py-3 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-7xl">
              <LaunchOfferBanner />
            </div>
          </section>
        ) : null}

        {/* ── Hero ─────────────────────────────────────────── */}
        <section id="shop" ref={heroRef} className="relative overflow-hidden px-4 pb-16 pt-8 sm:px-6 sm:pb-20 sm:pt-12 lg:px-8 lg:pt-14">
          {/* Background layers */}
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute inset-0 bg-[linear-gradient(160deg,#faf8ff_0%,#f3f0ff_40%,#e8e3ff_70%,#faf8ff_100%)]" />
            <div className="absolute -left-40 -top-40 h-[600px] w-[600px] rounded-full bg-[#4f46e5]/8 blur-[100px]" />
            <div className="absolute -right-20 top-20 h-[400px] w-[400px] rounded-full bg-[#7c43ab]/10 blur-[80px]" />
            <div className="absolute bottom-0 left-1/2 h-[300px] w-[700px] -translate-x-1/2 rounded-full bg-[#bce5ff]/30 blur-[80px]" />
          </div>

          <div className="mx-auto grid w-full max-w-7xl items-center gap-10 lg:grid-cols-[1fr_420px] xl:grid-cols-[1fr_460px]">
            {/* Left: copy */}
            <motion.div
              className="w-full min-w-0 max-w-2xl"
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-[#4f46e5]/20 bg-white px-3.5 py-1.5 text-xs font-black uppercase tracking-widest text-[#4f46e5] shadow-sm">
                <span className="size-1.5 rounded-full bg-[#4f46e5] animate-pulse" />
                Hyperlocal Commerce
              </span>

              <h1 className="mt-5 text-balance text-[2.6rem] font-black leading-[1.03] tracking-[-0.02em] text-[#131b2e] sm:text-6xl lg:text-[5rem]"
                style={{ fontFamily: "var(--font-display)" }}>
                Order from your<br />
                <span className="bg-[linear-gradient(135deg,#4f46e5,#7c43ab)] bg-clip-text text-transparent">
                  neighbourhood
                </span>
              </h1>

              <p className="mt-5 max-w-[30rem] text-lg font-medium leading-8 text-[#464555]">
                Local shopping, secure payments, store dashboards, and delivery tracking in one clean app.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-4 text-sm font-semibold text-[#464555]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={15} className="text-green-500" /> Secure payments
                </span>
                <span className="flex items-center gap-1.5">
                  <Zap size={15} className="text-[#4f46e5]" /> Live order status
                </span>
                <span className="flex items-center gap-1.5">
                  <Star size={15} className="text-amber-400" /> Verified riders
                </span>
              </div>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#4f46e5] px-8 text-base font-black text-white shadow-[0_16px_40px_rgba(79,70,229,0.32)] transition hover:bg-[#3d35c7] hover:shadow-[0_20px_50px_rgba(79,70,229,0.4)] active:scale-[0.97]"
                  to={shoppingRoute}
                >
                  Start Shopping
                  <ArrowRight size={18} />
                </Link>
                <Link
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#131b2e]/12 bg-white px-7 text-base font-black text-[#131b2e] shadow-sm transition hover:border-[#4f46e5]/40 hover:text-[#4f46e5] hover:shadow-md"
                  to={ROUTES.STORE_OWNER_HOME}
                >
                  Open role apps
                </Link>
              </div>

              {/* Role tiles */}
              <div className="mt-6 flex flex-wrap gap-2">
                {[
                  { label: "Customer", desc: "Order nearby", to: getHomeRoute(USER_ROLES.CUSTOMER) },
                  { label: "Store Owner", desc: "List for free", to: getHomeRoute(USER_ROLES.STORE_OWNER) },
                  { label: "Delivery Partner", desc: "Ops-issued login", to: getHomeRoute(USER_ROLES.LOCAL_MOBILITY_PROVIDER) },
                  { label: "Street Vendor", desc: "Broadcast live", to: getHomeRoute(USER_ROLES.THELA_VENDOR) },
                ].map(({ label, desc, to }) => (
                  <Link
                    key={label}
                    to={to}
                    className="inline-flex flex-col rounded-xl border border-[#131b2e]/8 bg-white/80 px-3.5 py-2 backdrop-blur-sm transition hover:border-[#4f46e5]/30 hover:bg-white hover:shadow-md"
                  >
                    <span className="text-xs font-black text-[#131b2e]">{label}</span>
                    <span className="text-[0.7rem] font-semibold text-[#464555]">{desc}</span>
                  </Link>
                ))}
              </div>
            </motion.div>

            {/* Right: phone mockup */}
            <motion.div
              className="relative overflow-visible"
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Decorative block behind phone */}
              <div className="absolute right-0 top-8 hidden h-[400px] w-[240px] rounded-l-[3.5rem] bg-[linear-gradient(145deg,#6d5dfc,#4f46e5)] opacity-80 lg:block" />
              {/* Feature card */}
              <FadeUp delay={0.3} className="absolute -left-6 bottom-14 z-10 hidden w-52 rounded-2xl bg-white/95 p-4 shadow-[0_20px_60px_rgba(30,22,51,0.14)] ring-1 ring-[#131b2e]/6 backdrop-blur xl:block">
                <Store className="text-[#4f46e5]" size={26} />
                <h2 className="mt-3 text-lg font-black text-[#131b2e]" style={{ fontFamily: "var(--font-display)" }}>Local stores first.</h2>
                <p className="mt-1.5 text-xs font-medium leading-5 text-[#464555]">Browse nearby stock, cart fast, and track cleanly.</p>
                <div className="mt-3 grid gap-1.5">
                  {["Fresh products", "Nearby sellers", "Live support"].map((item) => (
                    <div key={item} className="flex items-center gap-2 text-xs font-bold text-[#283044]">
                      <CheckMark />
                      {item}
                    </div>
                  ))}
                </div>
              </FadeUp>
              <div className="relative flex justify-center lg:justify-end">
                <PhonePreview />
              </div>
            </motion.div>
          </div>
        </section>

        {/* ── Platform stats strip ─────────────────────────── */}
        <section className="border-y border-[#131b2e]/6 bg-white">
          <div className="mx-auto max-w-7xl">
            <div className="grid grid-cols-2 divide-x divide-y divide-[#131b2e]/6 lg:grid-cols-4 lg:divide-y-0">
              {platformStats.map((stat, i) => (
                <FadeUp key={stat.label} delay={i * 0.05}>
                  <div className="flex flex-col gap-1 px-6 py-6">
                    <span className="text-2xl font-black text-[#4f46e5]" style={{ fontFamily: "var(--font-display)" }}>{stat.value}</span>
                    <span className="text-sm font-bold text-[#131b2e]">{stat.label}</span>
                    <span className="text-xs font-medium text-[#464555]">{stat.note}</span>
                  </div>
                </FadeUp>
              ))}
            </div>
          </div>
        </section>

        {/* ── Platform facts ───────────────────────────────── */}
        <section className="bg-[#faf8ff] px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <FadeUp>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-[#4f46e5]">Why BlipOut</p>
              <h2 className="mt-2 max-w-2xl text-3xl font-black leading-tight text-[#131b2e] sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
                Everything in one place
              </h2>
            </FadeUp>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {platformFacts.map((fact, index) => (
                <FadeUp key={fact.title} delay={index * 0.06}>
                  <article className="h-full rounded-2xl border border-[#131b2e]/6 bg-white p-5 shadow-[0_4px_16px_rgba(30,22,51,0.05)] transition hover:shadow-[0_8px_28px_rgba(79,70,229,0.1)] hover:-translate-y-0.5">
                    <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-[#eeeaff] text-[#4f46e5]">
                      <CheckCircle2 size={20} />
                    </div>
                    <p className="text-base font-black text-[#131b2e]">{fact.title}</p>
                    <p className="mt-2 text-sm font-medium leading-6 text-[#464555]">{fact.body}</p>
                  </article>
                </FadeUp>
              ))}
            </div>
          </div>
        </section>

        {/* ── How it works ─────────────────────────────────── */}
        <section id="how-it-works" className="bg-white px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <FadeUp>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-[#4f46e5]">Simple steps</p>
              <h2 className="mt-2 max-w-2xl text-3xl font-black leading-tight text-[#131b2e] sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
                How it works
              </h2>
              <p className="mt-3 max-w-xl text-base font-medium leading-7 text-[#464555]">
                A faster local shopping flow, built around where you actually are.
              </p>
            </FadeUp>
            <div className="mt-10 grid gap-5 lg:grid-cols-3">
              {howItWorks.map(({ Icon, title, body }, index) => (
                <FadeUp key={title} delay={index * 0.08}>
                  <article className="relative h-full overflow-hidden rounded-2xl border border-[#131b2e]/6 bg-[#faf8ff] p-6 shadow-[0_4px_16px_rgba(30,22,51,0.05)] transition hover:shadow-[0_8px_28px_rgba(79,70,229,0.1)] hover:-translate-y-0.5">
                    <span
                      className="absolute right-4 top-4 font-black text-[4rem] leading-none text-[#4f46e5]/7"
                      aria-hidden="true"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {index + 1}
                    </span>
                    <div className="relative">
                      <div className="flex size-14 items-center justify-center rounded-2xl bg-[#4f46e5] text-white shadow-[0_8px_20px_rgba(79,70,229,0.3)]">
                        <Icon size={26} />
                      </div>
                      <div className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-white text-xs font-black text-[#4f46e5] shadow-sm ring-1 ring-[#4f46e5]/20">
                        {index + 1}
                      </div>
                    </div>
                    <h3 className="mt-5 text-xl font-black text-[#131b2e]" style={{ fontFamily: "var(--font-display)" }}>{title}</h3>
                    <p className="mt-3 text-sm font-medium leading-7 text-[#464555]">{body}</p>
                  </article>
                </FadeUp>
              ))}
            </div>
          </div>
        </section>

        {/* ── Role cards ───────────────────────────────────── */}
        <section className="bg-[#131b2e] px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <FadeUp>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-[#a5b4fc]">Built for everyone</p>
              <h2 className="mt-2 max-w-2xl text-3xl font-black leading-tight text-white sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
                Every role in your neighbourhood
              </h2>
            </FadeUp>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {roleCards.map(({ role, Icon, color, lightColor, benefits, cta, to }, index) => (
                <FadeUp key={role} delay={index * 0.06}>
                  <article className="flex h-full flex-col rounded-2xl border border-white/8 bg-white/5 p-5 backdrop-blur-sm transition hover:bg-white/10">
                    <div className={`flex size-12 items-center justify-center rounded-xl ${color} text-white shadow-lg`}>
                      <Icon size={22} />
                    </div>
                    <h3 className="mt-4 text-lg font-black text-white">{role}</h3>
                    <div className="mt-3 flex flex-1 flex-col gap-2">
                      {benefits.map((benefit) => (
                        <p key={benefit} className="flex gap-2 text-sm font-medium leading-6 text-white/65">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#a5b4fc]" />
                          {benefit}
                        </p>
                      ))}
                    </div>
                    <Link
                      to={to}
                      className="mt-5 inline-flex items-center gap-1 text-sm font-black text-[#a5b4fc] transition hover:text-white"
                    >
                      {cta} <ChevronRight size={15} />
                    </Link>
                  </article>
                </FadeUp>
              ))}
            </div>
          </div>
        </section>

        {/* ── Trust section ────────────────────────────────── */}
        <section className="bg-[#faf8ff] px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <FadeUp>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-[#4f46e5]">Built to last</p>
              <h2 className="mt-2 max-w-2xl text-3xl font-black leading-tight text-[#131b2e] sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
                Built to feel dependable
              </h2>
            </FadeUp>
            <div className="mt-8 grid gap-4 lg:grid-cols-3">
              {trustPoints.map(({ title, body, Icon, accent, bg }, index) => (
                <FadeUp key={title} delay={index * 0.06}>
                  <article className="h-full rounded-2xl border border-[#131b2e]/6 bg-white p-6 shadow-[0_4px_16px_rgba(30,22,51,0.05)]">
                    <div className="flex size-12 items-center justify-center rounded-2xl" style={{ background: bg, color: accent }}>
                      <Icon size={24} />
                    </div>
                    <h3 className="mt-5 text-xl font-black text-[#131b2e]" style={{ fontFamily: "var(--font-display)" }}>{title}</h3>
                    <p className="mt-3 text-sm font-medium leading-7 text-[#464555]">{body}</p>
                  </article>
                </FadeUp>
              ))}
            </div>
          </div>
        </section>

        {/* ── App install CTA ──────────────────────────────── */}
        <section className="relative overflow-hidden bg-[#4f46e5] px-4 py-14 sm:px-6 lg:px-8">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -right-20 -top-20 h-80 w-80 rounded-full bg-white/8 blur-3xl" />
            <div className="absolute -bottom-10 left-10 h-60 w-60 rounded-full bg-[#7c43ab]/40 blur-3xl" />
          </div>
          <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-[1.25rem] bg-white/15 text-white backdrop-blur-sm sm:size-20">
              <Smartphone size={34} />
            </div>
            <div className="flex-1">
              <p className="text-xs font-black uppercase tracking-widest text-white/70">Install for free</p>
              <h2 className="mt-1 text-2xl font-black text-white sm:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
                Add BlipOut to your home screen
              </h2>
              <p className="mt-2 text-sm font-medium leading-6 text-white/75">
                Works like a native app — no app store needed. Tap the install prompt in your browser.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:shrink-0">
              <Link
                to={shoppingRoute}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-7 text-sm font-black text-[#4f46e5] shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition hover:bg-[#f0eeff]"
              >
                Start Shopping <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>

        {/* ── FAQ ──────────────────────────────────────────── */}
        <section className="bg-white px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl">
            <FadeUp>
              <p className="text-center text-xs font-black uppercase tracking-[0.2em] text-[#4f46e5]">Got questions?</p>
              <h2 className="mt-2 text-center text-3xl font-black text-[#131b2e] sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
                Common questions
              </h2>
            </FadeUp>
            <FadeUp delay={0.08}>
              <Accordion type="single" collapsible className="mt-8 divide-y divide-[#131b2e]/6 rounded-2xl border border-[#131b2e]/6 bg-[#faf8ff] px-5 shadow-sm">
                {faqs.map(([question, answer], index) => (
                  <AccordionItem key={question} value={`item-${index}`} className="border-0">
                    <AccordionTrigger className="text-left text-sm font-bold text-[#131b2e] hover:text-[#4f46e5] [&[data-state=open]]:text-[#4f46e5]">
                      {question}
                    </AccordionTrigger>
                    <AccordionContent className="text-sm font-medium leading-7 text-[#464555]">
                      {answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </FadeUp>
          </div>
        </section>

        {/* ── Workflows strip ──────────────────────────────── */}
        <section className="bg-[#faf8ff] px-4 py-12 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-black text-[#131b2e]">BlipOut workflows</h2>
                <p className="mt-1 text-sm font-medium text-[#464555]">Official updates, launch offer details, and role guidance live in Community.</p>
              </div>
              <Link to={ROUTES.COMMUNITY} className="text-sm font-black text-[#4f46e5] transition hover:text-[#3525cd]">
                Open community →
              </Link>
            </div>
            <FadeUp>
              <div className="mt-5 grid auto-cols-[minmax(260px,1fr)] grid-flow-col gap-4 overflow-x-auto pb-2 md:grid-flow-row md:grid-cols-3 md:overflow-visible md:pb-0">
                {workflowNotes.map((post) => (
                  <Link
                    key={post.title}
                    to={ROUTES.COMMUNITY}
                    className="rounded-2xl border border-[#131b2e]/6 bg-white px-5 py-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <span className="rounded-full bg-[#4f46e5] px-3 py-1 text-xs font-black text-white">{post.tag}</span>
                    <p className="mt-3 text-base font-black leading-6 text-[#131b2e]">{post.title}</p>
                  </Link>
                ))}
              </div>
            </FadeUp>
          </div>
        </section>

      </main>

      {/* ── Footer ───────────────────────────────────────── */}
      <footer className="border-t border-[#131b2e]/8 bg-[#131b2e] px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
            <div className="col-span-2 lg:col-span-1">
              <BlipOutWordmark
                markClassName="rounded-xl"
                textClassName="text-white"
              />
              <p className="mt-4 text-sm font-medium text-white/60">Hyperlocal commerce, delivered.</p>
              <p className="mt-2 text-xs font-medium text-white/40">© 2026 BlipOut</p>
              <div className="mt-4 flex gap-2">
                <a
                  href="tel:7989228853"
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  Call us
                </a>
                <a
                  href="mailto:contact@blipout.com"
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  Email us
                </a>
              </div>
            </div>
            <FooterLinks title="Platform" links={[
              ["Customer app", ROUTES.CUSTOMER_HOME],
              ["Store owner app", ROUTES.STORE_OWNER_HOME],
              ["Delivery partner app", ROUTES.DELIVERY_PARTNER_HOME],
              ["Street vendor app", ROUTES.THELA_VENDOR_HOME],
              ["Community", ROUTES.COMMUNITY],
            ]} />
            <FooterLinks title="Company" links={[
              ["Privacy Policy", ROUTES.PRIVACY],
              ["Refund Policy", ROUTES.REFUND_POLICY],
              ["Terms of Service", ROUTES.TERMS_CUSTOMER],
              ["Delete Account", ROUTES.DELETE_ACCOUNT],
            ]} />
            <FooterLinks title="Role T&Cs" links={[
              ["Customer T&C", ROUTES.TERMS_CUSTOMER],
              ["Store Owner T&C", ROUTES.TERMS_STORE],
              ["Delivery Partner T&C", ROUTES.TERMS_PARTNER],
              ["Vendor T&C", ROUTES.TERMS_THELA],
            ]} />
          </div>

          {/* Grievance officer — legal requirement */}
          <div className="mt-8 rounded-2xl border border-white/8 bg-white/5 p-5">
            <h3 className="text-[0.68rem] font-black uppercase tracking-[0.22em] text-white/50">Grievance Officer</h3>
            <p className="mt-2 text-sm font-bold text-white/80">{grievanceOfficerName}</p>
            <a className="mt-0.5 inline-block text-sm font-medium text-white/50 transition hover:text-[#a5b4fc]" href={`mailto:${grievanceOfficerEmail}`}>
              {grievanceOfficerEmail}
            </a>
            <p className="mt-3 text-[0.68rem] font-medium leading-5 text-white/30">
              BlipOut is operated in compliance with applicable Indian laws including the IT Act, Consumer Protection Act, and DPDP Act 2023.
              Registered in India. All disputes subject to local jurisdiction.
            </p>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        <PwaInstallPrompt />
      </AnimatePresence>
    </div>
  );
}
