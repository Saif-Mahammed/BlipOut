import "@/App.css";
import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { ErrorState } from "@/components/Primitives";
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

const RoleRoute = ({ allow, loginTo, children }) => {
  const { role, loading, isAuthed, sessionError, retrySession } = useAuth();
  if (isAuthed && loading) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-slate-500">Loading…</div>;
  if (isAuthed && sessionError) {
    return <div className="mx-auto max-w-2xl px-4 py-12"><ErrorState message={sessionError} onRetry={retrySession} testid="session-restore-error" /></div>;
  }
  if (isAuthed && !role) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-slate-500">Restoring your account…</div>;
  if (!isAuthed && loginTo) return <Navigate to={loginTo} replace />;
  return allow.includes(role) ? children : <Navigate to="/" replace />;
};

const CustomerRoute = ({ children }) => {
  const { role, loading, isAuthed, sessionError, retrySession } = useAuth();
  if (isAuthed && loading) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-slate-500">Loading…</div>;
  if (isAuthed && sessionError) return <div className="mx-auto max-w-2xl px-4 py-12"><ErrorState message={sessionError} onRetry={retrySession} testid="session-restore-error" /></div>;
  if (isAuthed && !role) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-slate-500">Restoring your account…</div>;
  if (role === "thela_vendor") return <Navigate to="/thela" replace />;
  if (role === "local_mobility_provider") return <Navigate to="/delivery" replace />;
  if (role === "admin") return <Navigate to="/admin" replace />;
  return role === "store_owner" ? <Navigate to="/store" replace /> : children;
};

const HomeRoute = () => {
  const { role, loading, isAuthed, sessionError, retrySession } = useAuth();
  if (isAuthed && loading) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-slate-500">Loading…</div>;
  if (isAuthed && sessionError) return <div className="mx-auto max-w-2xl px-4 py-12"><ErrorState message={sessionError} onRetry={retrySession} testid="session-restore-error" /></div>;
  if (isAuthed && !role) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-slate-500">Restoring your account…</div>;
  if (!isAuthed) return <Landing />;
  if (role === "admin") return <Navigate to="/admin" replace />;
  if (role === "thela_vendor") return <Navigate to="/thela" replace />;
  if (role === "local_mobility_provider") return <Navigate to="/delivery" replace />;
  if (role === "store_owner") return <Navigate to="/store" replace />;
  return <Navigate to="/shop" replace />;
};

const AuthedRoute = ({ children }) => {
  const { isAuthed, loading } = useAuth();
  if (isAuthed && loading) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-slate-500">Loading…</div>;
  return isAuthed ? children : <Navigate to="/login" replace />;
};

function MainAppContent() {
  const { role, isAuthed } = useAuth();
  const showCustomerUi = !isAuthed || role === "customer";
  return (
    <>
      <ScrollTop />
      <div className="min-h-screen bg-[#FAF7F2] text-slate-600">
        <Chrome><TopBar /></Chrome>
        <main>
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
        </main>
        {showCustomerUi && <Chrome><BottomTabs /></Chrome>}
        {showCustomerUi && <CartBar />}
        {showCustomerUi && <Onboarding />}
        {role !== "thela_vendor" && role !== "admin" && <BlipChat />}
        {showCustomerUi && <CartDrawer />}
        {showCustomerUi && <TopupModal />}
        {showCustomerUi && <LocationPicker />}
        <div id="gt-el" className="hidden" />
        <Toaster position="top-center" theme="light" toastOptions={{ className: "rounded-xl border-slate-200" }} />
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
  );
}

export default App;
