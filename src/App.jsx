import "@/App.css";
import { Component, Suspense, lazy, useCallback, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/sonner";
import { ErrorState } from "@/components/Primitives";
import { api, reportFrontendError } from "@/lib/api";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ShopProvider } from "@/context/ShopContext";
import TopBar from "@/components/TopBar";
import BottomTabs from "@/components/BottomTabs";
import Footer from "@/components/Footer";
import CartDrawer from "@/components/CartDrawer";
import TopupModal from "@/components/TopupModal";
import LocationPicker from "@/components/LocationPicker";
import CartBar from "@/components/CartBar";
import BlipChat from "@/components/BlipChat";
import AriaGuidePet from "@/components/AriaGuidePet";
import IncomingCallBanner from "@/components/IncomingCallBanner";
import { subscribeOpenDialer } from "@/lib/voiceCall";
import { Phone, RefreshCw } from "lucide-react";
import { useTranslateWidget } from "@/components/LangSwitch";

const BlipOutDialerModal = lazy(() => import("@/components/BlipOutDialerModal"));
const Home = lazy(() => import("@/pages/Home"));
const Categories = lazy(() => import("@/pages/Categories"));
const Landing = lazy(() => import("@/pages/Landing"));
const Orders = lazy(() => import("@/pages/Orders"));
const Login = lazy(() => import("@/pages/Login"));
const Account = lazy(() => import("@/pages/Account"));
const Community = lazy(() => import("@/pages/Community"));
const StoreDashboard = lazy(() => import("@/pages/StoreDashboard"));
const DeliveryDashboard = lazy(() => import("@/pages/DeliveryDashboard"));
const ThelaDashboard = lazy(() => import("@/pages/ThelaDashboard"));
const StorePage = lazy(() => import("@/pages/StorePage"));
const ProductPage = lazy(() => import("@/pages/ProductPage"));
const AdminDashboard = lazy(() => import("@/pages/AdminDashboard"));
const NotFound = lazy(() => import("@/pages/SystemPages").then((m) => ({ default: m.NotFound })));
const WalletPage = lazy(() => import("@/pages/AccountSections").then((m) => ({ default: m.WalletPage })));
const SupportPage = lazy(() => import("@/pages/AccountSections").then((m) => ({ default: m.SupportPage })));
const PrivacyPolicy = lazy(() => import("@/pages/LegalPages").then((m) => ({ default: m.PrivacyPolicy })));
const TermsAndConditions = lazy(() => import("@/pages/LegalPages").then((m) => ({ default: m.TermsAndConditions })));
const RefundCancellationPolicy = lazy(() => import("@/pages/LegalPages").then((m) => ({ default: m.RefundCancellationPolicy })));
const GrievancePortal = lazy(() => import("@/pages/LegalPages").then((m) => ({ default: m.GrievancePortal })));

const withNext = (loginTo, location) => {
  const target = `${location.pathname}${location.search || ""}`;
  if (!target.startsWith("/") || target.startsWith("//") || target === "/" || target.startsWith("/login")) {
    return loginTo;
  }
  const sep = loginTo.includes("?") ? "&" : "?";
  return `${loginTo}${sep}next=${encodeURIComponent(target)}`;
};

const ScrollTop = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
};

const Chrome = ({ children }) => (useLocation().pathname === "/" ? null : children);

const PageLoader = ({ label = "Loading…" }) => (
  <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-24 text-center">
    <span className="grid h-12 w-12 animate-pulse place-items-center rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] font-display text-lg font-bold text-[#E59500] shadow-card">B</span>
    <p className="mt-3 text-sm font-medium text-[#4E5659]">{label}</p>
  </div>
);

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    reportFrontendError({ message: error?.message || "Render error", stack: error?.stack || "", source: "react-error-boundary" });
  }
  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-lg px-4 py-16">
          <ErrorState
            message="Something unexpected happened while loading this screen."
            onRetry={() => { this.setState({ error: null }); window.location.reload(); }}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

const RoleRoute = ({ allow, loginTo, children }) => {
  const { role, loading, isAuthed, sessionError, retrySession } = useAuth();
  const location = useLocation();
  if (isAuthed && loading) return <PageLoader />;
  if (isAuthed && sessionError) {
    return <div className="mx-auto max-w-2xl px-4 py-12"><ErrorState message={sessionError} onRetry={retrySession} testid="session-restore-error" /></div>;
  }
  if (isAuthed && !role) return <PageLoader label="Restoring your account…" />;
  if (!isAuthed && loginTo) return <Navigate to={withNext(loginTo, location)} replace />;
  return allow.includes(role) ? children : <Navigate to="/" replace />;
};

const CustomerRoute = ({ children }) => {
  const { role, loading, isAuthed, sessionError, retrySession } = useAuth();
  if (isAuthed && loading) return <PageLoader />;
  if (isAuthed && sessionError) return <div className="mx-auto max-w-2xl px-4 py-12"><ErrorState message={sessionError} onRetry={retrySession} testid="session-restore-error" /></div>;
  if (isAuthed && !role) return <PageLoader label="Restoring your account…" />;
  if (role === "thela_vendor") return <Navigate to="/thela" replace />;
  if (role === "local_mobility_provider") return <Navigate to="/delivery" replace />;
  if (role === "admin") return <Navigate to="/admin" replace />;
  return role === "store_owner" ? <Navigate to="/store" replace /> : children;
};

const HomeRoute = () => {
  const { role, loading, isAuthed, sessionError, retrySession } = useAuth();
  if (isAuthed && loading) return <PageLoader />;
  if (isAuthed && sessionError) return <div className="mx-auto max-w-2xl px-4 py-12"><ErrorState message={sessionError} onRetry={retrySession} testid="session-restore-error" /></div>;
  if (isAuthed && !role) return <PageLoader label="Restoring your account…" />;
  if (!isAuthed) return <Landing />;
  if (role === "admin") return <Navigate to="/admin" replace />;
  if (role === "thela_vendor") return <Navigate to="/thela" replace />;
  if (role === "local_mobility_provider") return <Navigate to="/delivery" replace />;
  if (role === "store_owner") return <Navigate to="/store" replace />;
  return <Navigate to="/shop" replace />;
};

const AuthedRoute = ({ children }) => {
  const { isAuthed, loading } = useAuth();
  const location = useLocation();
  if (isAuthed && loading) return <PageLoader />;
  return isAuthed ? children : <Navigate to={withNext("/login", location)} replace />;
};

function MainAppContent() {
  const { role, isAuthed } = useAuth();
  const { pathname } = useLocation();
  const [dialerOpen, setDialerOpen] = useState(false);
  const [dialerPreset, setDialerPreset] = useState(null);
  const [dialerStore, setDialerStore] = useState(null);
  const [dialerIncoming, setDialerIncoming] = useState(null);
  const [dialerAllowed, setDialerAllowed] = useState(false);
  const [dialerError, setDialerError] = useState(false);
  const showCustomerUi = !isAuthed || role === "customer";
  const onAppChrome = pathname !== "/" && pathname !== "/login";
  const showDialerFab = isAuthed && dialerAllowed && onAppChrome;
  const showDialerRetry = isAuthed && dialerError && !dialerAllowed && onAppChrome;

  const checkDialerAccess = useCallback(() => {
    if (!isAuthed) {
      setDialerAllowed(false);
      setDialerError(false);
      return Promise.resolve();
    }
    return api.callAccess()
      .then((res) => {
        setDialerAllowed(Boolean(res?.showDialer));
        setDialerError(false);
      })
      .catch(() => {
        setDialerError(true);
      });
  }, [isAuthed]);

  useEffect(() => {
    if (!isAuthed) {
      setDialerAllowed(false);
      setDialerError(false);
      return undefined;
    }
    let alive = true;
    const run = () => {
      api.callAccess()
        .then((res) => {
          if (!alive) return;
          setDialerAllowed(Boolean(res?.showDialer));
          setDialerError(false);
        })
        .catch(() => {
          if (!alive) return;
          setDialerError(true);
        });
    };
    run();
    const timer = window.setInterval(run, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [isAuthed, pathname, role]);

  useEffect(() => subscribeOpenDialer((opts) => {
    setDialerPreset(opts?.number ? String(opts.number) : null);
    setDialerStore(opts?.storeId ? { id: String(opts.storeId), name: opts?.storeName || "Store" } : null);
    if (opts?.incomingCall) setDialerIncoming(opts.incomingCall);
    setDialerOpen(true);
  }), []);

  const fabBottomClass = ["store_owner", "thela_vendor", "local_mobility_provider", "admin"].includes(role)
    ? "bottom-5 lg:bottom-6"
    : "bottom-[calc(env(safe-area-inset-bottom)+72px)] lg:bottom-6";

  return (
    <>
      <ScrollTop />
      <div className="min-h-screen overflow-x-hidden bg-background text-[#4E5659]">
        <Chrome><TopBar /></Chrome>
        <main id="main-content" tabIndex={-1}>
          <AppErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<HomeRoute />} />
                <Route path="/shop" element={<CustomerRoute><Home /></CustomerRoute>} />
                <Route path="/categories" element={<CustomerRoute><Categories /></CustomerRoute>} />
                <Route path="/s/:storeId" element={<CustomerRoute><StorePage /></CustomerRoute>} />
                <Route path="/s/:storeId/p/:productId" element={<CustomerRoute><ProductPage /></CustomerRoute>} />
                <Route path="/orders" element={<CustomerRoute><Orders /></CustomerRoute>} />
                <Route path="/orders/:orderId" element={<CustomerRoute><Orders /></CustomerRoute>} />
                <Route path="/community" element={<CustomerRoute><Community /></CustomerRoute>} />
                <Route path="/login" element={<Login />} />
                <Route path="/account" element={<AuthedRoute><Account /></AuthedRoute>} />
                <Route path="/account/wallet" element={<CustomerRoute><AuthedRoute><WalletPage /></AuthedRoute></CustomerRoute>} />
                <Route path="/account/support" element={<AuthedRoute><SupportPage /></AuthedRoute>} />
                <Route path="/store" element={<RoleRoute allow={["store_owner"]} loginTo="/login?as=shop"><StoreDashboard /></RoleRoute>} />
                <Route path="/delivery" element={<RoleRoute allow={["local_mobility_provider"]} loginTo="/login?as=delivery&method=password"><DeliveryDashboard /></RoleRoute>} />
                <Route path="/delivery-partner" element={<Navigate to="/login?as=delivery&method=password" replace />} />
                <Route path="/delivery/login" element={<Navigate to="/login?as=delivery&method=password" replace />} />
                <Route path="/thela/login" element={<Navigate to="/login?as=thela" replace />} />
                <Route path="/thela" element={<RoleRoute allow={["thela_vendor"]} loginTo="/login?as=thela"><ThelaDashboard /></RoleRoute>} />
                <Route path="/admin" element={<RoleRoute allow={["admin"]} loginTo="/login"><AdminDashboard /></RoleRoute>} />
                <Route path="/blipout-admin" element={<RoleRoute allow={["admin"]} loginTo="/login"><AdminDashboard /></RoleRoute>} />
                <Route path="/user-dashboard" element={<Navigate to="/shop" replace />} />
                <Route path="/store-dashboard" element={<Navigate to="/store" replace />} />
                <Route path="/thela-dashboard" element={<Navigate to="/thela" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </AppErrorBoundary>
        </main>
        {showCustomerUi && <Chrome><Footer /></Chrome>}
        {showCustomerUi && <Chrome><BottomTabs /></Chrome>}
        {showCustomerUi && <CartBar />}
        {isAuthed && <IncomingCallBanner />}
        {showDialerFab && (
          <button
            type="button"
            onClick={() => setDialerOpen(true)}
            aria-label="Open BlipOut Phone Dialer"
            title="Call any BlipOut number or Aria (1000-0000)"
            className={`fixed left-3 z-30 flex h-12 items-center gap-2 rounded-xl bg-[#E59500] px-3.5 text-xs font-semibold text-[#22252A] shadow-card-hover ring-1 ring-[#22252A]/15 transition hover:bg-[#C98200] active:scale-95 sm:h-14 sm:px-4 sm:text-sm lg:left-6 ${fabBottomClass}`}
          >
            <Phone className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="hidden sm:inline">Dialer</span>
          </button>
        )}
        {showDialerRetry && (
          <button
            type="button"
            data-testid="dialer-access-retry"
            onClick={checkDialerAccess}
            aria-label="Retry checking calling availability"
            title="Couldn't verify call eligibility. Tap to retry."
            className={`fixed left-3 z-30 flex h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-[#FDF3DC] px-3 text-xs font-semibold text-[#573700] shadow-card transition hover:bg-[#F9E5B5] lg:left-6 ${fabBottomClass}`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Calls unavailable · Retry</span>
          </button>
        )}
        {isAuthed && dialerOpen && (
          <Suspense fallback={null}>
            <BlipOutDialerModal
              open={dialerOpen}
              initialNumber={dialerPreset}
              initialStoreId={dialerStore?.id || null}
              initialStoreName={dialerStore?.name || null}
              initialIncomingCall={dialerIncoming}
              onClose={() => { setDialerOpen(false); setDialerPreset(null); setDialerStore(null); setDialerIncoming(null); }}
            />
          </Suspense>
        )}
        {role !== "admin" && <BlipChat />}
        {role !== "admin" && <AriaGuidePet />}
        {showCustomerUi && <CartDrawer />}
        {showCustomerUi && <TopupModal />}
        {showCustomerUi && <LocationPicker />}
        <div id="gt-el" className="hidden" />
        <Toaster position="top-center" theme="light" toastOptions={{ className: "rounded-xl border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A] shadow-card-hover" }} />
      </div>
    </>
  );
}

function MainApp() {
  useTranslateWidget();
  return (
    <AuthProvider>
      <ShopProvider>
        <MainAppContent />
      </ShopProvider>
    </AuthProvider>
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />
            <Route path="/terms" element={<TermsAndConditions />} />
            <Route path="/terms-and-conditions" element={<Navigate to="/terms" replace />} />
            <Route path="/refunds" element={<RefundCancellationPolicy />} />
            <Route path="/refund-policy" element={<Navigate to="/refunds" replace />} />
            <Route path="/grievance" element={<GrievancePortal />} />
            <Route path="*" element={<MainApp />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
