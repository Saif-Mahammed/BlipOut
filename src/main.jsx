/* eslint-disable react-refresh/only-export-components */
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter as Router, Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import "./index.css";
import { AuthProvider, useAuth, useUser } from "@/lib/auth";
import { installGlobalErrorReporting, reportFrontendError } from "@/lib/error-reporting";
import { ToastProvider } from "@/components/Toast";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import ThemeFloatingToggle from "@/components/ThemeFloatingToggle";
import {
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  getDashboardRoute,
  normalizeRole,
} from "@/lib/app-config";

const App = React.lazy(() => import("./App"));
const StoreOwnerDashboard = React.lazy(() => import("./pages/StoreOwnerDashboard"));
const UserDashboard = React.lazy(() => import("./pages/UserDashboard"));
const DeliveryPartnerDashboard = React.lazy(() => import("./pages/DeliveryPartnerDashboard"));
const ThelaDashboard = React.lazy(() => import("./pages/ThelaDashboard"));
const Login = React.lazy(() => import("./pages/Login"));
const Signup = React.lazy(() => import("./pages/Signup"));
const ForgotPassword = React.lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = React.lazy(() => import("./pages/ResetPassword"));
const AuthCallback = React.lazy(() => import("./pages/AuthCallback"));
const CustomerOnboarding = React.lazy(() => import("./pages/CustomerOnboarding"));
const StoreOwnerOnboarding = React.lazy(() => import("./pages/StoreOwnerOnboarding"));
const AdminDashboard = React.lazy(() => import("./pages/AdminDashboard"));
const TermsAndConditions = React.lazy(() => import("./pages/TermsAndConditions"));
const PrivacyPolicy = React.lazy(() => import("./pages/PrivacyPolicy"));
const DeleteAccount = React.lazy(() => import("./pages/DeleteAccount"));
const Community = React.lazy(() => import("./pages/Community"));
const NotFound = React.lazy(() => import("./pages/NotFound"));

installGlobalErrorReporting();

const ASSET_RECOVERY_KEY = "blipout_asset_recovery_url";
const ASSET_RECOVERY_PARAM = "blipout_refresh";

function safeStorageGet(storage, key) {
  try {
    return storage?.getItem(key) || null;
  } catch {
    return null;
  }
}

function safeStorageSet(storage, key, value) {
  try {
    storage?.setItem(key, value);
  } catch {
    // Storage can be unavailable in restricted mobile webviews.
  }
}

function safeStorageRemove(storage, key) {
  try {
    storage?.removeItem(key);
  } catch {
    // Storage can be unavailable in restricted mobile webviews.
  }
}

function getErrorText(error) {
  return [
    error?.name,
    error?.message,
    error?.stack,
    typeof error === "string" ? error : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function isRecoverableAssetLoadError(error) {
  const text = getErrorText(error).toLowerCase();
  return [
    "chunkloaderror",
    "loading chunk",
    "failed to fetch dynamically imported module",
    "importing a module script failed",
    "error loading dynamically imported module",
  ].some((signature) => text.includes(signature));
}

function recoverFromAssetLoadFailure(error) {
  if (typeof window === "undefined" || !isRecoverableAssetLoadError(error)) {
    return false;
  }

  const currentUrl = window.location.href;
  if (safeStorageGet(window.sessionStorage, ASSET_RECOVERY_KEY) === currentUrl) {
    return false;
  }

  safeStorageSet(window.sessionStorage, ASSET_RECOVERY_KEY, currentUrl);

  const nextUrl = new URL(currentUrl);
  nextUrl.searchParams.set(ASSET_RECOVERY_PARAM, String(Date.now()));

  window.location.replace(nextUrl.toString());
  return true;
}

if (typeof window !== "undefined") {
  const pendingStaticRoute = safeStorageGet(window.sessionStorage, "blipout_static_route");
  if (pendingStaticRoute && window.location.pathname === "/") {
    safeStorageRemove(window.sessionStorage, "blipout_static_route");
    window.history.replaceState(null, "", pendingStaticRoute);
  }

  window.addEventListener("unhandledrejection", (event) => {
    if (recoverFromAssetLoadFailure(event.reason)) {
      event.preventDefault();
    }
  });
}

class RuntimeErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
    this.recoveryResetTimer = null;
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidMount() {
    if (typeof window === "undefined") return;

    this.recoveryResetTimer = window.setTimeout(() => {
      safeStorageRemove(window.sessionStorage, ASSET_RECOVERY_KEY);
    }, 8000);
  }

  componentWillUnmount() {
    if (this.recoveryResetTimer) {
      window.clearTimeout(this.recoveryResetTimer);
    }
  }

  componentDidCatch(error, info) {
    reportFrontendError(error, {
      source: "react_error_boundary",
      componentStack: info?.componentStack || "",
      severity: "high",
    });

    if (this.recoveryResetTimer) {
      window.clearTimeout(this.recoveryResetTimer);
    }

    recoverFromAssetLoadFailure(error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center overflow-hidden bg-[var(--bo-surface)] px-5 py-8 text-[var(--bo-on-surface)]">
          <div className="w-full max-w-md rounded-[1.75rem] border border-[var(--brand-border)] bg-[var(--bo-surface-container-lowest)] p-6 text-center shadow-[var(--bo-card-shadow)] sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[var(--bo-primary)] sm:text-sm">
              BlipOut
            </p>
            <h1 className="mt-3 text-2xl font-bold leading-tight text-[var(--bo-on-surface)]">
              Refresh this screen
            </h1>
            <p className="mt-3 text-sm leading-7 text-[var(--bo-on-surface-variant)]">
              BlipOut caught a temporary display problem and sent a report. Refresh once to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#6c5ce7] px-5 text-sm font-bold text-white shadow-[0_16px_34px_rgba(108,92,231,0.26)] sm:w-auto"
            >
              Refresh app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const RouteLoader = () => (
  <div className="flex min-h-screen w-full items-center justify-center overflow-hidden bg-[var(--bo-surface)] px-5 text-[var(--bo-on-surface)]">
    <div className="w-full max-w-sm rounded-[1.5rem] border border-[var(--brand-border)] bg-[var(--bo-surface-container-lowest)] px-5 py-8 text-center shadow-[var(--bo-card-shadow)] sm:max-w-md sm:rounded-[2rem] sm:px-8 sm:py-10">
      <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[var(--bo-primary)] sm:text-sm">
        BlipOut
      </p>
      <h1 className="mt-3 text-2xl font-semibold tracking-normal text-[var(--bo-on-surface)]">
        Preparing your route
      </h1>
      <p className="mt-3 text-sm leading-7 text-[var(--bo-on-surface-variant)]">
        We&apos;re checking your session and taking you to the right screen.
      </p>
    </div>
  </div>
);

const ProtectedRoute = ({ children, requiredRole, allowedRoles }) => {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const snapshotRole = user?.role || user?.publicMetadata?.role;
  const userRole =
    snapshotRole
      ? normalizeRole(snapshotRole)
      : normalizeRole(safeStorageGet(window.localStorage, STORAGE_KEYS.USER_ROLE));

  if (!isLoaded) {
    return <RouteLoader />;
  }

  if (!isSignedIn) {
    const loginRoute =
      normalizeRole(requiredRole) === USER_ROLES.STORE_OWNER
        ? ROUTES.LOGIN_STORE
        : normalizeRole(requiredRole) === USER_ROLES.LOCAL_MOBILITY_PROVIDER
          ? ROUTES.LOGIN_PARTNER
          : normalizeRole(requiredRole) === USER_ROLES.THELA_VENDOR
            ? ROUTES.LOGIN_THELA
        : ROUTES.LOGIN_CUSTOMER;
    return <Navigate to={loginRoute} replace />;
  }

  const normalizedAllowedRoles = allowedRoles?.map((role) => normalizeRole(role)) || [];
  if (requiredRole && userRole !== normalizeRole(requiredRole)) {
    return <Navigate to={getDashboardRoute(userRole)} replace />;
  }

  if (normalizedAllowedRoles.length && !normalizedAllowedRoles.includes(userRole)) {
    return <Navigate to={getDashboardRoute(userRole)} replace />;
  }

  if (
    userRole === USER_ROLES.CUSTOMER &&
    typeof window !== "undefined" &&
    window.location.pathname !== ROUTES.CUSTOMER_ONBOARDING &&
    safeStorageGet(window.localStorage, STORAGE_KEYS.ONBOARDING_DONE) !== "true"
  ) {
    return <Navigate to={ROUTES.CUSTOMER_ONBOARDING} replace />;
  }

  return children;
};

const AuthRoute = ({ element }) => {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();

  if (!isLoaded) {
    return <RouteLoader />;
  }

  if (isSignedIn) {
    const snapshotRole = user?.role || user?.publicMetadata?.role;
    const userRole =
      snapshotRole
        ? normalizeRole(snapshotRole)
        : normalizeRole(safeStorageGet(window.localStorage, STORAGE_KEYS.USER_ROLE));
    if (
      userRole === USER_ROLES.CUSTOMER &&
      safeStorageGet(window.localStorage, STORAGE_KEYS.ONBOARDING_DONE) !== "true"
    ) {
      return <Navigate to={ROUTES.CUSTOMER_ONBOARDING} replace />;
    }
    return <Navigate to={getDashboardRoute(userRole)} replace />;
  }

  return element;
};

const LegacyDashboardRedirect = () => {
  const userRole = normalizeRole(safeStorageGet(window.localStorage, STORAGE_KEYS.USER_ROLE));
  return <Navigate to={getDashboardRoute(userRole)} replace />;
};

ReactDOM.createRoot(document.getElementById("root")).render(
  <RuntimeErrorBoundary>
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="blipout_theme"
    >
      <ToastProvider>
        <AuthProvider>
          <Router>
            <React.Suspense fallback={<RouteLoader />}>
              <Routes>
          <Route path={ROUTES.HOME} element={<App />} />
          <Route path={ROUTES.CALLBACK} element={<AuthCallback />} />

          <Route
            path={ROUTES.LOGIN_CUSTOMER}
            element={<AuthRoute element={<Login role={USER_ROLES.CUSTOMER} />} />}
          />
          <Route
            path={ROUTES.LOGIN_STORE}
            element={
              <AuthRoute element={<Login role={USER_ROLES.STORE_OWNER} />} />
            }
          />
          <Route
            path={ROUTES.LOGIN_PARTNER}
            element={
              <AuthRoute element={<Login role={USER_ROLES.LOCAL_MOBILITY_PROVIDER} />} />
            }
          />
          <Route
            path={ROUTES.LOGIN_THELA}
            element={<AuthRoute element={<Login role={USER_ROLES.THELA_VENDOR} />} />}
          />
          <Route
            path={ROUTES.SIGNUP}
            element={<AuthRoute element={<Signup />} />}
          />
          <Route
            path={ROUTES.FORGOT_PASSWORD}
            element={<ForgotPassword />}
          />
          <Route path={ROUTES.RESET_PASSWORD} element={<ResetPassword />} />
          <Route
            path={ROUTES.CUSTOMER_ONBOARDING}
            element={
              <ProtectedRoute requiredRole={USER_ROLES.CUSTOMER}>
                <CustomerOnboarding />
              </ProtectedRoute>
            }
          />
          <Route
            path={ROUTES.STORE_OWNER_ONBOARDING}
            element={
              <ProtectedRoute requiredRole={USER_ROLES.STORE_OWNER}>
                <StoreOwnerOnboarding />
              </ProtectedRoute>
            }
          />

          <Route
            path={ROUTES.USER_DASHBOARD}
            element={
              <ProtectedRoute requiredRole={USER_ROLES.CUSTOMER}>
                <UserDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path={ROUTES.STORE_DASHBOARD}
            element={
              <ProtectedRoute requiredRole={USER_ROLES.STORE_OWNER}>
                <StoreOwnerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path={ROUTES.DELIVERY_DASHBOARD}
            element={
              <ProtectedRoute requiredRole={USER_ROLES.LOCAL_MOBILITY_PROVIDER}>
                <DeliveryPartnerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path={ROUTES.THELA_DASHBOARD}
            element={
              <ProtectedRoute requiredRole={USER_ROLES.THELA_VENDOR}>
                <ThelaDashboard />
              </ProtectedRoute>
            }
          />
          <Route path={ROUTES.TERMS_CUSTOMER} element={<TermsAndConditions role={USER_ROLES.CUSTOMER} />} />
          <Route path={ROUTES.TERMS_STORE} element={<TermsAndConditions role={USER_ROLES.STORE_OWNER} />} />
          <Route path={ROUTES.TERMS_PARTNER} element={<TermsAndConditions role={USER_ROLES.LOCAL_MOBILITY_PROVIDER} />} />
          <Route path={ROUTES.TERMS_THELA} element={<TermsAndConditions role={USER_ROLES.THELA_VENDOR} />} />
          <Route path={ROUTES.PRIVACY} element={<PrivacyPolicy />} />
          <Route path={ROUTES.PRIVACY_POLICY} element={<PrivacyPolicy />} />
          <Route path={ROUTES.DELETE_ACCOUNT} element={<DeleteAccount />} />
          <Route path={ROUTES.COMMUNITY} element={<Community />} />
          <Route
            path={ROUTES.ADMIN}
            element={
              <ProtectedRoute allowedRoles={[USER_ROLES.ADMIN]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_DASHBOARD}
            element={
              <ProtectedRoute allowedRoles={[USER_ROLES.ADMIN]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route path={ROUTES.DASHBOARD} element={<LegacyDashboardRedirect />} />
          <Route
            path={ROUTES.LOGIN}
            element={<Navigate to={ROUTES.LOGIN_CUSTOMER} replace />}
          />
          <Route
            path={ROUTES.PROFILE}
            element={<LegacyDashboardRedirect />}
          />
          <Route
            path={ROUTES.SETTINGS}
            element={<LegacyDashboardRedirect />}
          />
          <Route
            path={ROUTES.SUPPORT}
            element={<Navigate to="/forgot-password" replace />}
          />

          <Route path={ROUTES.NOT_FOUND} element={<NotFound />} />
              </Routes>
            </React.Suspense>
            <ThemeFloatingToggle />
            <CookieConsentBanner />
          </Router>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  </RuntimeErrorBoundary>
);

if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
