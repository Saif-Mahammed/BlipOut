/* eslint-disable react-refresh/only-export-components */
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from "react-router-dom";
import "./index.css";
import { AuthProvider } from "@/lib/auth";
import { useAuth, useUser } from "@/lib/auth-hooks";
import { installGlobalErrorReporting, reportFrontendError } from "@/lib/error-reporting";
import { ToastProvider } from "@/components/Toast";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import DpdpNoticeGate from "@/components/DpdpNoticeGate";
import TermsAcceptanceGate from "@/components/TermsAcceptanceGate";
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
const RefundPolicy = React.lazy(() => import("./pages/RefundPolicy"));
const DeleteAccount = React.lazy(() => import("./pages/DeleteAccount"));
const Community = React.lazy(() => import("./pages/Community"));
const NotFound = React.lazy(() => import("./pages/NotFound"));

installGlobalErrorReporting();
removeDarkModePreference();
installHistoryNavigationGuard();

const ASSET_RECOVERY_KEY = "blipout_asset_recovery_url";
const ASSET_RECOVERY_PARAM = "blipout_refresh";

function removeDarkModePreference() {
  if (typeof document === "undefined") return;
  try {
    window.localStorage?.removeItem("blipout_theme");
    window.localStorage?.removeItem("theme");
  } catch {
    // Light mode remains the only supported presentation when storage is blocked.
  }
  document.documentElement.classList.remove("dark");
  document.documentElement.style.colorScheme = "light";
  document.documentElement.dataset.theme = "light";
  document.documentElement.dataset.blipoutTheme = "light";
  const keepLightOnly = () => {
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "light";
    document.documentElement.dataset.theme = "light";
    document.documentElement.dataset.blipoutTheme = "light";
  };
  new MutationObserver(keepLightOnly).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme", "data-blipout-theme", "style"],
  });
}

function installHistoryNavigationGuard() {
  if (typeof window === "undefined" || window.__blipoutHistoryNavigationGuard) return;

  window.__blipoutHistoryNavigationGuard = true;
  const originalReplaceState = window.history.replaceState.bind(window.history);
  const originalPushState = window.history.pushState.bind(window.history);
  const calls = [];

  const normalizeUrl = (url) => {
    if (url == null) return window.location.href;
    try {
      return new URL(String(url), window.location.href).href;
    } catch {
      return String(url);
    }
  };

  const shouldSkipNavigation = (url) => {
    const now = Date.now();
    while (calls.length && now - calls[0] > 10_000) calls.shift();
    calls.push(now);

    if (normalizeUrl(url) === window.location.href) {
      return true;
    }

    return calls.length > 40;
  };

  window.history.replaceState = function guardedReplaceState(state, title, url) {
    if (shouldSkipNavigation(url)) return undefined;
    return originalReplaceState(state, title, url);
  };

  window.history.pushState = function guardedPushState(state, title, url) {
    if (shouldSkipNavigation(url)) return undefined;
    return originalPushState(state, title, url);
  };
}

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

  window.addEventListener(
    "error",
    (event) => {
      const target = event.target;
      const tagName = target?.tagName;
      const failedSource = target?.src || target?.href || "";
      const failedAsset =
        ["SCRIPT", "LINK"].includes(tagName) &&
        /\/assets\/.+\.(js|css)$/i.test(failedSource);
      if (failedAsset && recoverFromAssetLoadFailure(new Error(`Failed to load asset: ${failedSource}`))) {
        event.preventDefault();
      }
    },
    true,
  );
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
        <div className="flex min-h-screen items-center justify-center bg-[#faf8ff] px-5 py-8">
          <div className="w-full max-w-md rounded-[1.75rem] border border-[#131b2e]/8 bg-white p-6 text-center shadow-[0_24px_60px_rgba(30,22,51,0.08)] sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#4f46e5] sm:text-sm">
              BlipOut
            </p>
            <h1 className="mt-3 text-2xl font-bold leading-tight text-[#131b2e]">
              Refresh this screen
            </h1>
            <p className="mt-3 text-sm leading-7 text-[#464555]">
              BlipOut caught a temporary display problem and sent a report. Refresh once to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#4f46e5] px-5 text-sm font-bold text-white shadow-[0_16px_34px_rgba(108,92,231,0.26)] sm:w-auto"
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
  <div className="flex min-h-screen items-center justify-center bg-[#faf8ff] px-6">
    <div className="rounded-[2rem] border border-[#131b2e]/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(245,246,250,0.9))] px-8 py-10 text-center shadow-[0_24px_60px_rgba(30,22,51,0.1)]">
      <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#4f46e5]">
        BlipOut
      </p>
      <h1 className="mt-3 text-2xl font-semibold tracking-[-0.04em] text-[#131b2e]">
        Preparing your route
      </h1>
      <p className="mt-3 text-sm leading-7 text-[#464555]">
        We&apos;re checking your session and taking you to the right screen.
      </p>
    </div>
  </div>
);

const SafeNavigate = ({ to, replace = true, state }) => {
  const location = useLocation();
  const targetPath = typeof to === "string" ? to : to?.pathname || "";
  const targetSearch = typeof to === "object" && to?.search ? to.search : "";
  const currentPath = `${location.pathname}${location.search}`;
  const nextPath = `${targetPath}${targetSearch}`;

  if (!targetPath || currentPath === nextPath) {
    return null;
  }

  return <Navigate to={to} replace={replace} state={state} />;
};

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
    return <SafeNavigate to={loginRoute} replace />;
  }

  const normalizedAllowedRoles = allowedRoles?.map((role) => normalizeRole(role)) || [];
  if (requiredRole && userRole !== normalizeRole(requiredRole)) {
    return <SafeNavigate to={getDashboardRoute(userRole)} replace />;
  }

  if (normalizedAllowedRoles.length && !normalizedAllowedRoles.includes(userRole)) {
    return <SafeNavigate to={getDashboardRoute(userRole)} replace />;
  }

  if (
    userRole === USER_ROLES.CUSTOMER &&
    typeof window !== "undefined" &&
    window.location.pathname !== ROUTES.CUSTOMER_ONBOARDING &&
    safeStorageGet(window.localStorage, STORAGE_KEYS.ONBOARDING_DONE) !== "true"
  ) {
    return <SafeNavigate to={ROUTES.CUSTOMER_ONBOARDING} replace />;
  }

  return (
    <TermsAcceptanceGate role={userRole}>
      {children}
    </TermsAcceptanceGate>
  );
};

const AuthRoute = ({ element }) => {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return <RouteLoader />;
  }

  void isSignedIn;

  return element;
};

const LegacyDashboardRedirect = () => {
  const userRole = normalizeRole(safeStorageGet(window.localStorage, STORAGE_KEYS.USER_ROLE));
  return <SafeNavigate to={getDashboardRoute(userRole)} replace />;
};

function GlobalImageLoadingDefaults() {
  React.useEffect(() => {
    if (typeof document === "undefined") return undefined;

    const applyDefaults = (root = document) => {
      root.querySelectorAll?.("img").forEach((image) => {
        if (!image.hasAttribute("loading")) image.setAttribute("loading", "lazy");
        if (!image.hasAttribute("decoding")) image.setAttribute("decoding", "async");
      });
    };

    applyDefaults();
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          if (node.tagName === "IMG") {
            applyDefaults({ querySelectorAll: () => [node] });
            return;
          }
          applyDefaults(node);
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return null;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <RuntimeErrorBoundary>
    <>
      <ToastProvider>
        <AuthProvider>
          <Router>
            <GlobalImageLoadingDefaults />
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
          <Route path={ROUTES.REFUND_POLICY} element={<RefundPolicy />} />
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
            element={<SafeNavigate to={ROUTES.LOGIN_CUSTOMER} replace />}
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
            element={<SafeNavigate to="/forgot-password" replace />}
          />

          <Route path={ROUTES.NOT_FOUND} element={<NotFound />} />
            </Routes>
          </React.Suspense>
            <DpdpNoticeGate />
            <CookieConsentBanner />
          </Router>
        </AuthProvider>
      </ToastProvider>
    </>
  </RuntimeErrorBoundary>
);

if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations()
    .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
    .catch(() => {});
}
