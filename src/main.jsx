import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter as Router, Navigate, Route, Routes } from "react-router-dom";
import App from "./App";
import StoreOwnerDashboard from "./pages/StoreOwnerDashboard";
import UserDashboard from "./pages/UserDashboard";
import DeliveryPartnerDashboard from "./pages/DeliveryPartnerDashboard";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import AuthCallback from "./pages/AuthCallback";
import "./index.css";
import { AuthProvider, useAuth } from "@/lib/auth";
import {
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  getDashboardRoute,
  normalizeRole,
} from "@/lib/app-config";

const RouteLoader = () => (
  <div className="flex min-h-screen items-center justify-center bg-[#f8f2ea] px-6">
    <div className="rounded-[2rem] border border-[#191412]/8 bg-[linear-gradient(180deg,rgba(255,252,248,0.96),rgba(252,244,236,0.9))] px-8 py-10 text-center shadow-[0_24px_60px_rgba(39,24,18,0.08)]">
      <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#a06954]">
        BlipOut
      </p>
      <h1 className="mt-3 text-2xl font-semibold tracking-[-0.04em] text-[#191412]">
        Preparing your route
      </h1>
      <p className="mt-3 text-sm leading-7 text-[#65564d]">
        We&apos;re checking your session and taking you to the right screen.
      </p>
    </div>
  </div>
);

const ProtectedRoute = ({ children, requiredRole }) => {
  const { isLoaded, isSignedIn } = useAuth();
  const userRole = normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE));

  if (!isLoaded) {
    return <RouteLoader />;
  }

  if (!isSignedIn) {
    const loginRoute =
      normalizeRole(requiredRole) === USER_ROLES.STORE_OWNER
        ? ROUTES.LOGIN_STORE
        : normalizeRole(requiredRole) === USER_ROLES.LOCAL_MOBILITY_PROVIDER
          ? ROUTES.LOGIN_PARTNER
        : ROUTES.LOGIN_CUSTOMER;
    return <Navigate to={loginRoute} replace />;
  }

  if (requiredRole && userRole !== normalizeRole(requiredRole)) {
    return <Navigate to={getDashboardRoute(userRole)} replace />;
  }

  return children;
};

const AuthRoute = ({ element }) => {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return <RouteLoader />;
  }

  if (isSignedIn) {
    const userRole = normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE));
    return <Navigate to={getDashboardRoute(userRole)} replace />;
  }

  return element;
};

const LegacyDashboardRedirect = () => {
  const userRole = normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE));
  return <Navigate to={getDashboardRoute(userRole)} replace />;
};

ReactDOM.createRoot(document.getElementById("root")).render(
  <AuthProvider>
    <Router>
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
            path={ROUTES.SIGNUP}
            element={<AuthRoute element={<Signup />} />}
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
            element={<Navigate to={ROUTES.HOME} replace />}
          />

          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
      </Routes>
    </Router>
  </AuthProvider>
);
