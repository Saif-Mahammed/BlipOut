import "@/App.css";
import { Component, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/sonner";
import { ErrorState } from "@/components/Primitives";
import { api, reportFrontendError } from "@/lib/api";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ShopProvider } from "@/context/ShopContext";
import TopBar from "@/components/TopBar";
import BottomTabs from "@/components/BottomTabs";
import CartDrawer from "@/components/CartDrawer";
import TopupModal from "@/components/TopupModal";
import LocationPicker from "@/components/LocationPicker";
import CartBar from "@/components/CartBar";
import Onboarding from "@/components/Onboarding";
import BlipChat from "@/components/BlipChat";
import IncomingCallBanner from "@/components/IncomingCallBanner";
import BlipOutDialerModal from "@/components/BlipOutDialerModal";
import { subscribeOpenDialer } from "@/lib/voiceCall";
import { Phone } from "lucide-react";
import { useTranslateWidget } from "@/components/LangSwitch";
import Home from "@/pages/Home";
import Landing from "@/pages/Landing";
import Orders from "@/pages/Orders";
import Login from "@/pages/Login";
import Account from "@/pages/Account";
import Community from "@/pages/Community";
import StoreDashboard from "@/pages/StoreDashboard";
import DeliveryDashboard from "@/pages/DeliveryDashboard";
import ThelaDashboard from "@/pages/ThelaDashboard";
import StorePage from "@/pages/StorePage";
import ProductPage from "@/pages/ProductPage";
import { NotFound } from "@/pages/SystemPages";
import AdminDashboard from "@/pages/AdminDashboard";
import { WalletPage, SupportPage } from "@/pages/AccountSections";
import { PrivacyPolicy, TermsAndConditions, RefundCancellationPolicy, GrievancePortal } from "@/pages/LegalPages";

const ScrollTop = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
};

const Chrome = ({ children }) => (useLocation().pathname === "/" ? null : children);

const PageLoader = ({ label = "Loading…" }) => (
  <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-24 text-center">
    <span className="grid h-12 w-12 animate-pulse place-items-center rounded-2xl border border-[#E5DDD0] bg-white font-display text-lg font-bold text-[#1C1915] shadow-card">B</span>
    <p className="mt-3 text-sm font-medium text-[#5C544B]">{label}</p>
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
  if (isAuthed && loading) return <PageLoader />;
  if (isAuthed && sessionError) {
    return <div className="mx-auto max-w-2xl px-4 py-12"><ErrorState message={sessionError} onRetry={retrySession} testid="session-restore-error" /></div>;
  }
  if (isAuthed && !role) return <PageLoader label="Restoring your account…" />;
  if (!isAuthed && loginTo) return <Navigate to={loginTo} replace />;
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
  if (isAuthed && loading) return <PageLoader />;
  return isAuthed ? children : <Navigate to="/login" replace />;
};

function MainAppContent() {
  const { role, isAuthed } = useAuth();
  const { pathname } = useLocation();
  const [dialerOpen, setDialerOpen] = useState(false);
  const [dialerPreset, setDialerPreset] = useState(null);
  const [dialerStore, setDialerStore] = useState(null);
  const [dialerIncoming, setDialerIncoming] = useState(null);
  const [dialerAllowed, setDialerAllowed] = useState(false);
  const showCustomerUi = !isAuthed || role === "customer";
  // Dialer button appears for Customers (after order/stop/reservation), Delivery Partners (active delivery), Store Owners (delivery partners only), and Admin
  const showDialerFab = isAuthed && dialerAllowed && role !== "thela_vendor" && pathname !== "/" && pathname !== "/login";

  useEffect(() => {
    if (!isAuthed) {
      setDialerAllowed(false);
      return undefined;
    }
    let alive = true;
    const check = () => {
      api.callAccess()
        .then((res) => { if (alive) setDialerAllowed(Boolean(res?.showDialer)); })
        .catch(() => null);
    };
    check();
    const timer = window.setInterval(check, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [isAuthed, pathname, role]);

  useEffect(() => subscribeOpenDialer((opts) => {
    setDialerPreset(opts?.number ? String(opts.number) : null);
    setDialerStore(opts?.storeId ? { id: String(opts.storeId), name: opts?.storeName || "Store" } : null);
    if (opts?.incomingCall) setDialerIncoming(opts.incomingCall);
    setDialerOpen(true);
  }), []);
  return (
    <>
      <ScrollTop />
      <div className="min-h-screen overflow-x-hidden bg-[#FAF7F2] text-slate-600">
        <Chrome><TopBar /></Chrome>
        <main>
          <AppErrorBoundary>
            <Routes>
              <Route path="/" element={<HomeRoute />} />
              <Route path="/shop" element={<CustomerRoute><Home /></CustomerRoute>} />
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
              <Route path="/delivery" element={<RoleRoute allow={["local_mobility_provider"]} loginTo="/login"><DeliveryDashboard /></RoleRoute>} />
              <Route path="/thela/login" element={<Navigate to="/login?as=thela" replace />} />
              <Route path="/thela" element={<RoleRoute allow={["thela_vendor"]} loginTo="/login?as=thela"><ThelaDashboard /></RoleRoute>} />
              <Route path="/admin" element={<RoleRoute allow={["admin"]} loginTo="/login"><AdminDashboard /></RoleRoute>} />
              <Route path="/blipout-admin" element={<RoleRoute allow={["admin"]} loginTo="/login"><AdminDashboard /></RoleRoute>} />
              <Route path="/user-dashboard" element={<Navigate to="/shop" replace />} />
              <Route path="/store-dashboard" element={<Navigate to="/store" replace />} />
              <Route path="/thela-dashboard" element={<Navigate to="/thela" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AppErrorBoundary>
        </main>
        {showCustomerUi && <Chrome><BottomTabs /></Chrome>}
        {showCustomerUi && <CartBar />}
        {isAuthed && <IncomingCallBanner />}
        {showDialerFab && (
          <button
            type="button"
            onClick={() => setDialerOpen(true)}
            aria-label="Open BlipOut Phone Dialer"
            title="Call any BlipOut number or Aria (1000-0000)"
            className={`fixed left-3 z-30 flex h-12 items-center gap-2 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-[0_18px_40px_-12px_rgba(5,150,105,.55)] ring-1 ring-white/25 transition hover:bg-emerald-700 active:scale-95 sm:h-14 sm:px-4 sm:text-sm lg:left-6 ${["store_owner", "thela_vendor", "local_mobility_provider", "admin"].includes(role) ? "bottom-5 lg:bottom-6" : "bottom-[calc(env(safe-area-inset-bottom)+68px)] lg:bottom-6"}`}
          >
            <Phone className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="hidden sm:inline">Dialer</span>
          </button>
        )}
        {isAuthed && (
          <BlipOutDialerModal
            open={dialerOpen}
            initialNumber={dialerPreset}
            initialStoreId={dialerStore?.id || null}
            initialStoreName={dialerStore?.name || null}
            initialIncomingCall={dialerIncoming}
            onClose={() => { setDialerOpen(false); setDialerPreset(null); setDialerStore(null); setDialerIncoming(null); }}
          />
        )}
        {showCustomerUi && <Onboarding />}
        {role !== "thela_vendor" && role !== "admin" && <BlipChat />}
        {showCustomerUi && <CartDrawer />}
        {showCustomerUi && <TopupModal />}
        {showCustomerUi && <LocationPicker />}
        <div id="gt-el" className="hidden" />
        <Toaster position="top-center" theme="light" toastOptions={{ className: "rounded-xl border-[#E5DDD0] bg-white text-[#1C1915]" }} />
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
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
