import React from "react";
import ReactDOM from "react-dom/client";
import { ClerkProvider, SignedIn, SignedOut } from "@clerk/clerk-react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import App from "./App";
import StoreOwnerDashboard from "./pages/StoreOwnerDashboard";
import UserDashboard from "./pages/UserDashboard";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import "./index.css";

// Protected route component
const ProtectedRoute = ({ children, requiredRole }) => {
  // Get user role from localStorage for simplicity
  const userRole = localStorage.getItem("userRole") || "user";

  if (userRole !== requiredRole) {
    // Redirect to appropriate dashboard if wrong role
    return (
      <Navigate
        to={userRole === "store_owner" ? "/store-dashboard" : "/user-dashboard"}
        replace
      />
    );
  }

  return children;
};

// Route that redirects to appropriate dashboard when signed in
const AuthRoute = ({ element }) => {
  // Check if user is signed in via localStorage flag
  const isSignedIn = localStorage.getItem("isSignedIn") === "true";

  if (isSignedIn) {
    const userRole = localStorage.getItem("userRole") || "user";
    return (
      <Navigate
        to={userRole === "store_owner" ? "/store-dashboard" : "/user-dashboard"}
        replace
      />
    );
  }

  return element;
};

// Get Clerk publish key from env
const clerkKey =
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || "pk_test_demo_key";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Router>
      <ClerkProvider publishableKey={clerkKey}>
        <Routes>
          {/* Home */}
          <Route path="/" element={<App />} />

          {/* Login Pages */}
          <Route
            path="/login-customer"
            element={<AuthRoute element={<Login role="user" />} />}
          />
          <Route
            path="/login-store"
            element={<AuthRoute element={<Login role="store_owner" />} />}
          />

          {/* Signup */}
          <Route path="/signup" element={<AuthRoute element={<Signup />} />} />

          {/* User Dashboard - Protected for customers */}
          <Route
            path="/user-dashboard"
            element={
              <ProtectedRoute requiredRole="user">
                <UserDashboard />
              </ProtectedRoute>
            }
          />

          {/* Store Owner Dashboard - Protected for store owners */}
          <Route
            path="/store-dashboard"
            element={
              <ProtectedRoute requiredRole="store_owner">
                <StoreOwnerDashboard />
              </ProtectedRoute>
            }
          />

          {/* Catch-All Redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ClerkProvider>
    </Router>
  </React.StrictMode>
);
