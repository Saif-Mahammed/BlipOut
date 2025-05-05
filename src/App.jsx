import React, { useState, useEffect } from "react";
import { SignedIn, SignedOut, useUser, useClerk } from "@clerk/clerk-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      delayChildren: 0.3,
      staggerChildren: 0.2,
    },
  },
};

const itemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: { y: 0, opacity: 1 },
};

const App = () => {
  const navigate = useNavigate();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Check authentication on load
  useEffect(() => {
    // Check if user is signed in based on localStorage
    const isUserSignedIn = localStorage.getItem("isSignedIn") === "true";
    const userRole = localStorage.getItem("userRole");

    // If user is signed in, redirect to appropriate dashboard based on role
    if (isUserSignedIn && user) {
      if (userRole === "store_owner") {
        navigate("/store-dashboard");
      } else if (userRole === "user") {
        navigate("/user-dashboard");
      }
    }
  }, [navigate, user]);

  // Handle logout properly using Clerk's signOut method
  const handleLogout = async () => {
    try {
      // Close any open menus
      setIsMenuOpen(false);
      setIsMobileMenuOpen(false);

      // Show a logout message
      const logoutMessage = document.createElement("div");
      logoutMessage.className =
        "fixed top-4 right-4 bg-[#bce5ff] text-[#2b3939] px-5 py-3 rounded-xl border border-[#bce5ff]/50 font-medium shadow-md z-50";
      logoutMessage.textContent = "Signing you out...";
      document.body.appendChild(logoutMessage);

      // Clear user data from localStorage
      localStorage.removeItem("userRole");
      localStorage.setItem("isSignedIn", "false");

      // Use Clerk's signOut method
      await signOut();

      // Update the logout message
      logoutMessage.textContent = "Successfully logged out";

      // Remove the message after 3 seconds
      setTimeout(() => {
        document.body.removeChild(logoutMessage);
      }, 3000);

      // Navigate to home page
      navigate("/");
    } catch (error) {
      console.error("Error signing out:", error);
      // Show error message
      const errorMessage = document.createElement("div");
      errorMessage.className =
        "fixed top-4 right-4 bg-[#fdd6fd] text-[#2b3939] px-5 py-3 rounded-xl border border-[#fdd6fd]/50 font-medium shadow-md z-50";
      errorMessage.textContent = "Error signing out. Please try again.";
      document.body.appendChild(errorMessage);

      // Remove the error message after 3 seconds
      setTimeout(() => {
        document.body.removeChild(errorMessage);
      }, 3000);
    }
  };

  // Featured news for landing page
  const featuredNews = [
    {
      title: "New Store Categories Added",
      description:
        "We've added specialty and artisan stores to our platform, expanding product variety.",
      date: "March 28, 2025",
      badge: "New",
    },
    {
      title: "In-App Messaging Launched",
      description:
        "Now you can chat directly with store owners for inquiries and special requests.",
      date: "March 25, 2025",
      badge: "Update",
    },
    {
      title: "User Registration Milestone",
      description:
        "MayaBazzar welcomed its 100,000th user across all service regions.",
      date: "March 20, 2025",
      badge: "Milestone",
    },
  ];

  // Header Component
  const Header = () => (
    <header className="w-full px-4 sm:px-6 py-4 sm:py-5 flex justify-between items-center sticky top-0 z-20 backdrop-blur-md bg-[#f8f6f0]/80 border-b border-[#2b3939]/10 transition-all duration-300 shadow-sm">
      <div className="flex items-center">
        <span className="text-2xl sm:text-3xl mr-2">🏪</span>
        <h1 className="text-xl sm:text-2xl font-bold text-[#2b3939]">
          MAYABAZZAR
        </h1>
      </div>

      {/* Mobile Menu Button */}
      <button
        className="md:hidden p-2 rounded-lg focus:outline-none hover:bg-[#fdd6fd]/10 transition-colors"
        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        aria-label="Toggle mobile menu"
      >
        <svg
          className="w-6 h-6 text-[#2b3939]"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          {isMobileMenuOpen ? (
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M6 18L18 6M6 6l12 12"
            />
          ) : (
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M4 6h16M4 12h16M4 18h16"
            />
          )}
        </svg>
      </button>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="absolute top-full left-0 right-0 p-5 flex flex-col space-y-3 bg-[#f8f6f0] shadow-md border-t border-[#2b3939]/10 md:hidden z-30 animate-in slide-in-from-top duration-300">
          <SignedIn>
            <button
              onClick={() => {
                setActiveTab("dashboard");
                navigate("/dashboard");
                setIsMobileMenuOpen(false);
              }}
              className={`px-5 py-3 text-left rounded-lg font-medium text-base ${
                activeTab === "dashboard"
                  ? "bg-[#fdd6fd] text-[#2b3939]"
                  : "text-[#2b3939] hover:bg-[#fdd6fd]/10"
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => {
                navigate("/profile");
                setIsMobileMenuOpen(false);
              }}
              className="px-5 py-3 text-left rounded-lg font-medium text-base text-[#2b3939] hover:bg-[#bce5ff]/10"
            >
              Profile Settings
            </button>
            <button
              onClick={() => {
                handleLogout();
                setIsMobileMenuOpen(false);
              }}
              className="px-5 py-3 text-left rounded-lg font-medium text-base text-[#2b3939] hover:bg-[#fdd6fd]/20"
            >
              Sign Out
            </button>
          </SignedIn>
          <SignedOut>
            <button
              onClick={() => {
                navigate("/login-customer");
                setIsMobileMenuOpen(false);
              }}
              className="px-5 py-3 text-center rounded-lg font-medium text-base bg-[#fdd6fd] hover:bg-[#fdd6fd]/80 text-[#2b3939]"
            >
              Sign In
            </button>
            <button
              onClick={() => {
                navigate("/signup");
                setIsMobileMenuOpen(false);
              }}
              className="px-5 py-3 text-center rounded-lg font-medium text-base bg-[#2b3939] hover:bg-[#2b3939]/90 text-[#f8f6f0]"
            >
              Sign Up
            </button>
          </SignedOut>
        </div>
      )}

      {/* Desktop Menu */}
      <div className="hidden md:flex items-center gap-5">
        <SignedIn>
          <div className="hidden md:flex items-center space-x-8">
            <button
              onClick={() => {
                setActiveTab("dashboard");
                navigate("/dashboard");
              }}
              className={`text-base font-medium transition-colors ${
                activeTab === "dashboard"
                  ? "text-[#2b3939] border-b-2 border-[#fdd6fd] pb-1"
                  : "text-[#2b3939] hover:text-[#2b3939] hover:border-b-2 hover:border-[#bce5ff] pb-1"
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => navigate("/support")}
              className="text-base font-medium transition-colors text-[#2b3939] hover:text-[#2b3939] hover:border-b-2 hover:border-[#bce5ff] pb-1"
            >
              Support
            </button>
          </div>

          <div className="hidden md:flex items-center ml-6">
            <span className="mr-4 text-[#2b3939] font-medium">
              Hello, {user?.firstName || "User"}
            </span>
            <div className="relative">
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="focus:outline-none focus:ring-2 focus:ring-[#fdd6fd] rounded-full"
                aria-label="Open user menu"
              >
                <div className="w-10 h-10 bg-[#2b3939] rounded-full flex items-center justify-center text-[#f8f6f0] text-base font-medium shadow-sm border-2 border-[#f8f6f0] hover:border-[#fdd6fd] transition-colors">
                  {user?.firstName?.[0] || "U"}
                </div>
              </button>

              {/* User Menu */}
              {isMenuOpen && (
                <div className="absolute top-12 right-0 w-56 py-2 rounded-xl shadow-lg z-20 bg-[#f8f6f0] border border-[#2b3939]/10 transition-all duration-300 animate-in fade-in slide-in-from-top-5">
                  <div className="px-4 py-3 text-base border-b text-[#2b3939] border-[#2b3939]/10">
                    Signed in as{" "}
                    <span className="font-semibold">
                      {user?.firstName || "User"}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      navigate("/profile");
                      setIsMenuOpen(false);
                    }}
                    className="w-full text-left px-4 py-2.5 text-base text-[#2b3939] hover:bg-[#fdd6fd]/10 transition-colors"
                  >
                    Profile Settings
                  </button>
                  <button
                    onClick={() => {
                      navigate("/settings");
                      setIsMenuOpen(false);
                    }}
                    className="w-full text-left px-4 py-2.5 text-base text-[#2b3939] hover:bg-[#bce5ff]/10 transition-colors"
                  >
                    Settings
                  </button>
                  <div className="border-t border-[#2b3939]/10 my-1.5"></div>
                  <button
                    className="w-full text-left px-4 py-2.5 text-base text-[#2b3939] hover:bg-[#fdd6fd]/20 font-medium transition-colors"
                    onClick={handleLogout}
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </SignedIn>

        <SignedOut>
          <div className="hidden md:flex items-center space-x-4">
            <button
              onClick={() => navigate("/login-customer")}
              className="px-5 py-2.5 text-base font-medium rounded-lg transition-all bg-[#fdd6fd] hover:bg-[#fdd6fd]/80 text-[#2b3939] shadow-sm"
            >
              Sign In
            </button>
            <button
              onClick={() => navigate("/signup")}
              className="px-5 py-2.5 text-base font-medium rounded-lg transition-all bg-[#2b3939] hover:bg-[#2b3939]/90 text-[#f8f6f0] shadow-sm"
            >
              Sign Up
            </button>
          </div>
        </SignedOut>
      </div>
    </header>
  );

  // Landing Page Component
  const LandingPage = () => (
    <motion.div
      className="p-6 sm:p-8 rounded-2xl mb-8 w-full max-w-4xl shadow-md bg-white border border-[#2b3939]/10"
      variants={itemVariants}
    >
      <motion.div
        className="flex flex-col md:flex-row items-center gap-8 sm:gap-10 mb-10 sm:mb-12"
        variants={containerVariants}
      >
        <div className="md:w-1/2">
          <motion.h1
            className="text-3xl sm:text-4xl md:text-5xl font-bold mb-5 text-center md:text-left text-[#2b3939]"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.8 }}
          >
            Discover Local Stores Around You
          </motion.h1>
          <motion.p
            className="text-center md:text-left mb-6 text-base sm:text-lg text-[#2b3939]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.8 }}
          >
            MayaBazzar connects you with local stores in your neighborhood for
            the most convenient, personalized, and community-friendly shopping
            experience.
          </motion.p>
          <motion.div
            className="flex flex-wrap gap-2 sm:gap-4 justify-center md:justify-start"
            variants={itemVariants}
          >
            <span className="px-3 sm:px-4 py-1.5 text-sm font-medium rounded-full bg-[#fdd6fd] text-[#2b3939]">
              Local Shopping
            </span>
            <span className="px-3 sm:px-4 py-1.5 text-sm font-medium rounded-full bg-[#bce5ff] text-[#2b3939]">
              Community-Focused
            </span>
            <span className="px-3 sm:px-4 py-1.5 text-sm font-medium rounded-full bg-[#2b3939] text-[#f8f6f0]">
              Geo-Powered
            </span>
            <span className="px-3 sm:px-4 py-1.5 text-sm font-medium rounded-full bg-[#fdd6fd] text-[#2b3939]">
              Personalized
            </span>
          </motion.div>
        </div>
        <div className="md:w-1/2 mt-6 md:mt-0">
          <motion.div
            className="rounded-xl overflow-hidden p-6 bg-white border border-[#2b3939]/10 shadow-sm"
            variants={itemVariants}
            whileHover={{ scale: 1.02 }}
          >
            <h3 className="text-xl sm:text-2xl font-semibold mb-4 text-[#2b3939]">
              Latest Updates
            </h3>
            <div className="space-y-4 sm:space-y-5">
              {featuredNews.map((news, index) => (
                <div
                  key={index}
                  className="border-l-4 pl-4 sm:pl-5 border-[#2b3939]"
                >
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-base sm:text-lg font-medium text-[#2b3939]">
                      {news.title}
                    </h4>
                    <span
                      className={`text-sm px-3 py-1 rounded-full ${
                        news.badge === "New"
                          ? "bg-[#bce5ff] text-[#2b3939]"
                          : news.badge === "Update"
                            ? "bg-[#fdd6fd] text-[#2b3939]"
                            : "bg-[#2b3939] text-[#f8f6f0]"
                      }`}
                    >
                      {news.badge}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base text-[#2b3939]">
                    {news.description}
                  </p>
                  <p className="text-sm mt-1.5 text-[#2b3939]/70 font-medium">{news.date}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* Feature Cards */}
      <motion.div
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5 sm:gap-6 mb-10 sm:mb-12"
        variants={containerVariants}
      >
        <motion.div
          className="p-5 sm:p-6 rounded-xl relative overflow-hidden bg-white border border-[#2b3939]/10 shadow-sm"
          variants={itemVariants}
          whileHover={{ scale: 1.03 }}
        >
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#fdd6fd]"></div>
          <div className="text-3xl sm:text-4xl mb-3">🔍</div>
          <h3 className="text-lg sm:text-xl font-semibold mb-2 text-[#2b3939]">
            Easy Discovery
          </h3>
          <p className="text-base text-[#2b3939]">
            Find the best local stores near you with our intuitive
            location-based search.
          </p>
        </motion.div>

        <motion.div
          className="p-5 sm:p-6 rounded-xl relative overflow-hidden bg-white border border-[#2b3939]/10 shadow-sm"
          variants={itemVariants}
          whileHover={{ scale: 1.03 }}
        >
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#bce5ff]"></div>
          <div className="text-3xl sm:text-4xl mb-3">🛡️</div>
          <h3 className="text-lg sm:text-xl font-semibold mb-2 text-[#2b3939]">
            Trusted Reviews
          </h3>
          <p className="text-base text-[#2b3939]">
            Community-verified ratings and reviews to help you choose the right
            stores.
          </p>
        </motion.div>

        <motion.div
          className="p-5 sm:p-6 rounded-xl relative overflow-hidden bg-white border border-[#2b3939]/10 shadow-sm sm:col-span-2 md:col-span-1"
          variants={itemVariants}
          whileHover={{ scale: 1.03 }}
        >
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#2b3939]"></div>
          <div className="text-3xl sm:text-4xl mb-3">🌱</div>
          <h3 className="text-lg sm:text-xl font-semibold mb-2 text-[#2b3939]">
            Support Local
          </h3>
          <p className="text-base text-[#2b3939]">
            Help small businesses thrive in your community by connecting
            directly with local store owners.
          </p>
        </motion.div>
      </motion.div>

      <motion.div
        className="flex flex-col space-y-4 sm:space-y-5 max-w-xs sm:max-w-md mx-auto"
        variants={containerVariants}
      >
        <motion.div variants={itemVariants}>
          <button
            className="w-full bg-[#fdd6fd] hover:bg-[#fdd6fd]/90 px-5 sm:px-6 py-3 sm:py-4 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 shadow-md hover:shadow-lg transform hover:scale-[1.02] flex items-center justify-center text-[#2b3939]"
            onClick={() => {
              localStorage.setItem("userRole", "user");
              navigate("/login-customer");
            }}
          >
            <span className="mr-2 text-lg sm:text-xl">👤</span> Login as User
          </button>
        </motion.div>

        <motion.div variants={itemVariants}>
          <button
            className="w-full bg-[#bce5ff] hover:bg-[#bce5ff]/90 px-5 sm:px-6 py-3 sm:py-4 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 shadow-md hover:shadow-lg transform hover:scale-[1.02] flex items-center justify-center text-[#2b3939]"
            onClick={() => {
              localStorage.setItem("userRole", "store_owner");
              navigate("/login-store");
            }}
          >
            <span className="mr-2 text-lg sm:text-xl">🏪</span> Login as Store Owner
          </button>
        </motion.div>

        <motion.div variants={itemVariants}>
          <button
            className="w-full bg-[#2b3939] hover:bg-[#2b3939]/90 px-5 sm:px-6 py-3 sm:py-4 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 shadow-md hover:shadow-lg transform hover:scale-[1.02] flex items-center justify-center text-[#f8f6f0]"
            onClick={() => navigate("/signup")}
          >
            <span className="mr-2 text-lg sm:text-xl">✨</span> Sign Up
          </button>
        </motion.div>
      </motion.div>
    </motion.div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f6f0] text-[#2b3939]">
      {/* Header */}
      <Header />

      <motion.div
        className="flex-grow flex flex-col items-center justify-center w-full max-w-7xl px-5 mx-auto py-8 sm:py-12"
        initial="hidden"
        animate="visible"
        variants={containerVariants}
      >
        <SignedOut>
          <LandingPage />
        </SignedOut>

        <SignedIn>
          <motion.div
            className="text-center p-8 rounded-2xl shadow-md bg-white border border-[#2b3939]/10"
            variants={itemVariants}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <h1 className="text-3xl font-bold mb-5 text-[#2b3939]">
              Welcome Back, {user?.firstName || "Friend"}!
            </h1>
            <p className="text-lg mb-8 text-[#2b3939]">
              You're now signed in. Redirecting to your dashboard...
            </p>
            <div className="flex flex-wrap flex-col sm:flex-row gap-4 justify-center">
              <button
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#fdd6fd] text-[#2b3939] font-medium hover:bg-[#fdd6fd]/90 hover:shadow-md transition-all duration-300 text-base"
                onClick={() => {
                  localStorage.setItem("userRole", "user");
                  localStorage.setItem("isSignedIn", "true");
                  navigate("/user-dashboard");
                }}
              >
                User Dashboard
              </button>
              <button
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#2b3939] text-[#f8f6f0] font-medium hover:bg-[#2b3939]/90 hover:shadow-md transition-all duration-300 text-base"
                onClick={() => {
                  localStorage.setItem("userRole", "store_owner");
                  localStorage.setItem("isSignedIn", "true");
                  navigate("/store-dashboard");
                }}
              >
                Store Dashboard
              </button>
            </div>
          </motion.div>
        </SignedIn>
      </motion.div>

      {/* Footer */}
      <footer className="mt-auto py-8 px-4 text-center border-t border-[#2b3939]/10">
        <div className="flex flex-col space-y-3 max-w-4xl mx-auto">
          <p className="text-[#2b3939] text-base font-medium">
            © 2025 MayaBazzar — Created by Saif Mahammed
          </p>
          <p className="text-[#2b3939]/80 text-sm">
            Founder of Nocturnix Technologies Private Limited
          </p>
          <div className="mt-4 flex justify-center space-x-6">
            <a
              href="#"
              className="text-[#2b3939]/80 hover:text-[#2b3939] text-sm transition-colors font-medium hover:underline"
            >
              Privacy Policy
            </a>
            <a
              href="#"
              className="text-[#2b3939]/80 hover:text-[#2b3939] text-sm transition-colors font-medium hover:underline"
            >
              Terms of Service
            </a>
            <a
              href="#"
              className="text-[#2b3939]/80 hover:text-[#2b3939] text-sm transition-colors font-medium hover:underline"
            >
              Contact Us
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
