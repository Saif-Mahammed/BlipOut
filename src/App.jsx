import React, { useState, useEffect } from "react";
import { SignedIn, SignedOut, useUser, useClerk } from "@clerk/clerk-react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      delayChildren: 0.2,
      staggerChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { y: 15, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: {
      type: "spring",
      stiffness: 300,
      damping: 24,
    },
  },
  hover: {
    y: -5,
    transition: {
      type: "spring",
      stiffness: 400,
      damping: 10,
    },
  },
};

const App = () => {
  const navigate = useNavigate();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Modal states
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactForm, setContactForm] = useState({
    name: "",
    email: "",
    message: "",
  });
  const [formErrors, setFormErrors] = useState({});
  const [formSubmitted, setFormSubmitted] = useState(false);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        isMenuOpen &&
        !event.target.closest(".user-menu-container") &&
        !event.target.closest(".user-menu-button")
      ) {
        setIsMenuOpen(false);
      }

      if (
        isMobileMenuOpen &&
        !event.target.closest(".mobile-menu") &&
        !event.target.closest(".mobile-menu-button")
      ) {
        setIsMobileMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isMenuOpen, isMobileMenuOpen]);

  // Check authentication on load and redirect directly to the appropriate dashboard
  useEffect(() => {
    // Check if user is authenticated with Clerk
    if (user) {
      // Get user role from localStorage
      const userRole = localStorage.getItem("userRole");

      // Get location for personalized experience if permission given
      try {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            localStorage.setItem(
              "userLocation",
              JSON.stringify({
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
              })
            );
          },
          (error) => console.log("Location permission denied or error:", error)
        );
      } catch (error) {
        console.log("Geolocation not supported:", error);
      }

      // Set flag that user is authenticated
      localStorage.setItem("isSignedIn", "true");
      
      // Show welcome toast if we're on the home page
      if (window.location.pathname === "/") {
        showToast(`Welcome back, ${user.firstName || "valued customer"}!`);
        
        // Redirect based on role only if we're on the home page
        if (userRole === "store_owner" || userRole === "storeowner") {
          navigate("/store-dashboard");
        } else if (userRole === "user") {
          navigate("/user-dashboard");
        }
      }
    } else {
      // If not authenticated with Clerk, make sure isSignedIn is false
      localStorage.setItem("isSignedIn", "false");
      
      // If user tries to access protected routes, redirect to home
      const currentPath = window.location.pathname;
      if (currentPath.includes("dashboard")) {
        navigate("/");
        showToast("Please sign in to access your dashboard", "error");
      }
    }
  }, [navigate, user]);

  // Toast notification system
  const showToast = (message, type = "info") => {
    setToastMessage({ text: message, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Handle logout with improved UX
  const handleLogout = async () => {
    try {
      // Close any open menus
      setIsMenuOpen(false);
      setIsMobileMenuOpen(false);

      // Show logout message
      showToast("Signing you out...", "info");

      // Clear user data from localStorage with proper error handling
      try {
        localStorage.removeItem("userRole");
        localStorage.setItem("isSignedIn", "false");
        localStorage.removeItem("userLocation");
      } catch (storageError) {
        console.error("Error clearing localStorage:", storageError);
      }

      // Use Clerk's signOut method
      await signOut();

      // Update the logout message
      showToast("Successfully logged out", "success");

      // Navigate to home page
      navigate("/");
    } catch (error) {
      console.error("Error signing out:", error);
      showToast("Error signing out. Please try again.", "error");
    }
  };

  // Contact form handling
  const handleContactInput = (e) => {
    const { name, value } = e.target;
    setContactForm({
      ...contactForm,
      [name]: value,
    });

    // Clear error when user starts typing
    if (formErrors[name]) {
      setFormErrors({
        ...formErrors,
        [name]: null,
      });
    }
  };

  const validateContactForm = () => {
    const errors = {};
    if (!contactForm.name.trim()) errors.name = "Name is required";
    if (!contactForm.email.trim()) {
      errors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactForm.email)) {
      errors.email = "Please enter a valid email address";
    }
    if (!contactForm.message.trim()) errors.message = "Message is required";

    return errors;
  };

  const handleContactSubmit = (e) => {
    e.preventDefault();
    const errors = validateContactForm();

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    // Simulate form submission
    setTimeout(() => {
      setFormSubmitted(true);
      showToast(
        "Your message has been sent! We'll get back to you soon.",
        "success"
      );

      // Reset form after 2 seconds
      setTimeout(() => {
        setContactForm({ name: "", email: "", message: "" });
        setFormSubmitted(false);
        setShowContactModal(false);
      }, 2000);
    }, 1000);
  };

  // Featured news for landing page
  const featuredNews = [
    {
      title: "New Store Categories Added",
      description:
        "We've expanded our platform with specialty and artisan stores, offering you even more product variety.",
      date: "March 28, 2025",
      badge: "New",
    },
    {
      title: "In-App Messaging Launched",
      description:
        "Chat directly with store owners for inquiries and special requests through our new messaging system.",
      date: "March 25, 2025",
      badge: "Update",
    },
    {
      title: "User Registration Milestone",
      description:
        "MayaBazzar proudly welcomes its 100,000th user across all service regions. Thank you for your support!",
      date: "March 20, 2025",
      badge: "Milestone",
    },
  ];

  // Header Component with enhanced responsive behavior
  const Header = () => (
    <header className="w-full px-5 sm:px-8 py-4 sm:py-5 flex justify-between items-center sticky top-0 z-40 backdrop-blur-lg bg-[#f8f6f0]/80 border-b border-[#2b3939]/10 transition-all duration-300 shadow-sm">
      <motion.div
        className="flex items-center"
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5 }}
      >
        <motion.span
          className="text-2xl sm:text-3xl mr-2"
          whileHover={{ rotate: [0, -10, 10, -10, 0] }}
          transition={{ duration: 0.5 }}
        >
          🏪
        </motion.span>
        <h1 className="text-xl sm:text-2xl font-bold text-[#2b3939]">
          MAYABAZZAR
        </h1>
      </motion.div>

      {/* Mobile Menu Button with improved animation and accessibility */}
      <button
        className="md:hidden p-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#fdd6fd] hover:bg-[#fdd6fd]/10 transition-colors mobile-menu-button"
        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        aria-label="Toggle mobile menu"
        aria-expanded={isMobileMenuOpen}
      >
        <div className="w-6 h-6 relative flex flex-col justify-center items-center gap-1.5">
          <span
            className={`absolute w-6 h-0.5 bg-[#2b3939] rounded-full transform transition-all duration-300 ${isMobileMenuOpen ? "rotate-45" : "-translate-y-2"}`}
          ></span>
          <span
            className={`absolute w-6 h-0.5 bg-[#2b3939] rounded-full transition-all duration-300 ${isMobileMenuOpen ? "opacity-0" : "opacity-100"}`}
          ></span>
          <span
            className={`absolute w-6 h-0.5 bg-[#2b3939] rounded-full transform transition-all duration-300 ${isMobileMenuOpen ? "-rotate-45" : "translate-y-2"}`}
          ></span>
        </div>
      </button>

      {/* Mobile Menu with improved animation and accessibility */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            className="absolute top-full left-0 right-0 p-5 flex flex-col space-y-3 bg-[#f8f6f0] shadow-lg border-t border-[#2b3939]/10 md:hidden z-30 mobile-menu"
            initial={{ opacity: 0, height: 0, y: -10 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: -10 }}
            transition={{ duration: 0.3 }}
          >
            <SignedIn>
              <motion.button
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
                whileHover={{ x: 5 }}
                whileTap={{ scale: 0.98 }}
              >
                Dashboard
              </motion.button>
              <motion.button
                onClick={() => {
                  navigate("/profile");
                  setIsMobileMenuOpen(false);
                }}
                className="px-5 py-3 text-left rounded-lg font-medium text-base text-[#2b3939] hover:bg-[#bce5ff]/10"
                whileHover={{ x: 5 }}
                whileTap={{ scale: 0.98 }}
              >
                Profile Settings
              </motion.button>
              <motion.button
                onClick={() => {
                  handleLogout();
                  setIsMobileMenuOpen(false);
                }}
                className="px-5 py-3 text-left rounded-lg font-medium text-base text-[#2b3939] hover:bg-[#fdd6fd]/20"
                whileHover={{ x: 5 }}
                whileTap={{ scale: 0.98 }}
              >
                Sign Out
              </motion.button>
            </SignedIn>
            <SignedOut>
              <motion.button
                onClick={() => {
                  navigate("/login-customer");
                  setIsMobileMenuOpen(false);
                }}
                className="px-5 py-3 text-center rounded-lg font-medium text-base bg-[#fdd6fd] hover:bg-[#fdd6fd]/80 text-[#2b3939]"
                whileHover={{ x: 5 }}
                whileTap={{ scale: 0.98 }}
              >
                Sign In
              </motion.button>
              <motion.button
                onClick={() => {
                  navigate("/signup");
                  setIsMobileMenuOpen(false);
                }}
                className="px-5 py-3 text-center rounded-lg font-medium text-base bg-[#2b3939] hover:bg-[#2b3939]/90 text-[#f8f6f0]"
                whileHover={{ x: 5 }}
                whileTap={{ scale: 0.98 }}
              >
                Sign Up
              </motion.button>
              <div className="border-t border-[#2b3939]/10 pt-3 flex flex-col gap-2">
                <motion.button
                  onClick={() => {
                    setShowTermsModal(true);
                    setIsMobileMenuOpen(false);
                  }}
                  className="px-5 py-2 text-left rounded-lg font-medium text-sm text-[#2b3939]/70 hover:text-[#2b3939] hover:bg-[#2b3939]/5"
                  whileHover={{ x: 5 }}
                  whileTap={{ scale: 0.98 }}
                >
                  Terms of Service
                </motion.button>
                <motion.button
                  onClick={() => {
                    setShowPrivacyModal(true);
                    setIsMobileMenuOpen(false);
                  }}
                  className="px-5 py-2 text-left rounded-lg font-medium text-sm text-[#2b3939]/70 hover:text-[#2b3939] hover:bg-[#2b3939]/5"
                  whileHover={{ x: 5 }}
                  whileTap={{ scale: 0.98 }}
                >
                  Privacy Policy
                </motion.button>
                <motion.button
                  onClick={() => {
                    setShowContactModal(true);
                    setIsMobileMenuOpen(false);
                  }}
                  className="px-5 py-2 text-left rounded-lg font-medium text-sm text-[#2b3939]/70 hover:text-[#2b3939] hover:bg-[#2b3939]/5"
                  whileHover={{ x: 5 }}
                  whileTap={{ scale: 0.98 }}
                >
                  Contact Us
                </motion.button>
              </div>
            </SignedOut>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop Menu with enhanced animations */}
      <div className="hidden md:flex items-center gap-5">
        <SignedIn>
          <motion.div
            className="hidden md:flex items-center space-x-8"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            <motion.button
              onClick={() => {
                setActiveTab("dashboard");
                navigate("/dashboard");
              }}
              className={`text-base font-medium transition-colors ${
                activeTab === "dashboard"
                  ? "text-[#2b3939] border-b-2 border-[#fdd6fd] pb-1"
                  : "text-[#2b3939] hover:text-[#2b3939] hover:border-b-2 hover:border-[#bce5ff] pb-1"
              }`}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
            >
              Dashboard
            </motion.button>
            <motion.button
              onClick={() => navigate("/support")}
              className="text-base font-medium transition-colors text-[#2b3939] hover:text-[#2b3939] hover:border-b-2 hover:border-[#bce5ff] pb-1"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
            >
              Support
            </motion.button>
          </motion.div>

          <motion.div
            className="hidden md:flex items-center ml-6 user-menu-container"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <span className="mr-4 text-[#2b3939] font-medium">
              Hello, {user?.firstName || "User"}
            </span>
            <div className="relative">
              <motion.button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="focus:outline-none focus:ring-2 focus:ring-[#fdd6fd] rounded-full user-menu-button"
                aria-label="Open user menu"
                aria-expanded={isMenuOpen}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <div className="w-10 h-10 bg-[#2b3939] rounded-full flex items-center justify-center text-[#f8f6f0] text-base font-medium shadow-sm border-2 border-[#f8f6f0] hover:border-[#fdd6fd] transition-colors">
                  {user?.firstName?.[0] || "U"}
                </div>
              </motion.button>

              {/* User Menu with improved animation */}
              <AnimatePresence>
                {isMenuOpen && (
                  <motion.div
                    className="absolute top-12 right-0 w-56 py-2 rounded-xl shadow-lg z-40 bg-[#f8f6f0] border border-[#2b3939]/10"
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  >
                    <div className="px-4 py-3 text-base border-b text-[#2b3939] border-[#2b3939]/10">
                      Signed in as{" "}
                      <span className="font-semibold">
                        {user?.firstName || "User"}
                      </span>
                    </div>
                    <motion.button
                      onClick={() => {
                        navigate("/profile");
                        setIsMenuOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-base text-[#2b3939] hover:bg-[#fdd6fd]/10 transition-colors"
                      whileHover={{
                        x: 2,
                        backgroundColor: "rgba(253, 214, 253, 0.1)",
                      }}
                    >
                      Profile Settings
                    </motion.button>
                    <motion.button
                      onClick={() => {
                        navigate("/settings");
                        setIsMenuOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-base text-[#2b3939] hover:bg-[#bce5ff]/10 transition-colors"
                      whileHover={{
                        x: 2,
                        backgroundColor: "rgba(188, 229, 255, 0.1)",
                      }}
                    >
                      Settings
                    </motion.button>
                    <div className="border-t border-[#2b3939]/10 my-1.5"></div>
                    <motion.button
                      className="w-full text-left px-4 py-2.5 text-base text-[#2b3939] hover:bg-[#fdd6fd]/20 font-medium transition-colors"
                      onClick={handleLogout}
                      whileHover={{
                        x: 2,
                        backgroundColor: "rgba(253, 214, 253, 0.2)",
                      }}
                    >
                      Sign Out
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </SignedIn>

        <SignedOut>
          <motion.div
            className="hidden md:flex items-center space-x-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <motion.button
              onClick={() => navigate("/login-customer")}
              className="px-5 py-2.5 text-base font-medium rounded-lg transition-all bg-[#fdd6fd] hover:bg-[#fdd6fd]/80 text-[#2b3939] shadow-sm"
              whileHover={{ y: -2, scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Sign In
            </motion.button>
            <motion.button
              onClick={() => navigate("/signup")}
              className="px-5 py-2.5 text-base font-medium rounded-lg transition-all bg-[#2b3939] hover:bg-[#2b3939]/90 text-[#f8f6f0] shadow-sm"
              whileHover={{ y: -2, scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Sign Up
            </motion.button>
            <div className="border-l border-[#2b3939]/10 h-6 mx-1"></div>
            <div className="flex items-center space-x-4">
              <motion.button
                onClick={() => setShowTermsModal(true)}
                className="text-sm font-medium text-[#2b3939]/70 hover:text-[#2b3939] transition-colors"
                whileHover={{ y: -1 }}
              >
                Terms
              </motion.button>
              <motion.button
                onClick={() => setShowPrivacyModal(true)}
                className="text-sm font-medium text-[#2b3939]/70 hover:text-[#2b3939] transition-colors"
                whileHover={{ y: -1 }}
              >
                Privacy
              </motion.button>
              <motion.button
                onClick={() => setShowContactModal(true)}
                className="text-sm font-medium text-[#2b3939]/70 hover:text-[#2b3939] transition-colors"
                whileHover={{ y: -1 }}
              >
                Contact
              </motion.button>
            </div>
          </motion.div>
        </SignedOut>
      </div>
    </header>
  );

  // Toast notification
  const renderToast = () => {
    if (!toastMessage) return null;

    const bgColor =
      toastMessage.type === "success"
        ? "bg-[#bce5ff]"
        : toastMessage.type === "error"
          ? "bg-[#fdd6fd]"
          : "bg-[#bce5ff]";

    return (
      <motion.div
        className={`fixed top-4 right-4 ${bgColor} text-[#2b3939] px-5 py-3 rounded-xl border border-[#2b3939]/10 font-medium shadow-md z-50 max-w-sm`}
        initial={{ opacity: 0, y: -50, scale: 0.8 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.8 }}
        transition={{ type: "spring", stiffness: 400, damping: 15 }}
      >
        {toastMessage.text}
      </motion.div>
    );
  };

  // Modal component with enhanced transitions
  const Modal = ({
    isOpen,
    onClose,
    title,
    children,
    maxWidth = "max-w-2xl",
  }) => {
    if (!isOpen) return null;

    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <motion.div
          className={`bg-[#f8f6f0] rounded-2xl shadow-xl ${maxWidth} w-full max-h-[90vh] overflow-hidden`}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
        >
          <div className="p-5 border-b border-[#2b3939]/10 flex justify-between items-center sticky top-0 bg-[#f8f6f0] z-10">
            <h2 className="text-xl font-bold text-[#2b3939]">{title}</h2>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-[#2b3939]/5 transition-colors"
              aria-label="Close modal"
            >
              <svg
                className="w-5 h-5 text-[#2b3939]"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M6 18L18 6M6 6l12 12"
                ></path>
              </svg>
            </button>
          </div>
          <div className="p-5 overflow-auto max-h-[70vh]">{children}</div>
        </motion.div>
      </div>
    );
  };

  // Terms of Service Content
  const TermsOfServiceContent = () => (
    <div className="prose prose-sm max-w-none text-[#2b3939]">
      <h3 className="text-lg font-bold mb-3">1. Acceptance of Terms</h3>
      <p className="mb-4">
        By accessing or using MayaBazzar's services, you agree to be bound by
        these Terms of Service and all applicable laws and regulations. If you
        do not agree with any of these terms, you are prohibited from using or
        accessing this platform.
      </p>

      <h3 className="text-lg font-bold mb-3">2. Use License</h3>
      <p className="mb-4">
        Permission is granted to temporarily use MayaBazzar for personal,
        non-commercial transactional purposes only. This is the grant of a
        license, not a transfer of title, and under this license you may not:
      </p>
      <ul className="list-disc pl-5 mb-4 space-y-1">
        <li>Modify or copy the materials</li>
        <li>Use the materials for any commercial purpose</li>
        <li>
          Remove any copyright or other proprietary notations from the materials
        </li>
        <li>
          Transfer the materials to another person or "mirror" the materials on
          any other server
        </li>
      </ul>

      <h3 className="text-lg font-bold mb-3">3. User Accounts</h3>
      <p className="mb-4">
        When you create an account with us, you must provide accurate, complete,
        and current information. Failure to do so constitutes a breach of the
        Terms, which may result in immediate termination of your account.
      </p>
      <p className="mb-4">
        You are responsible for safeguarding the password you use to access the
        Service and for any activities or actions under your password. You agree
        not to disclose your password to any third party. You must notify us
        immediately upon becoming aware of any breach of security or
        unauthorized use of your account.
      </p>

      <h3 className="text-lg font-bold mb-3">
        4. Store Owner Responsibilities
      </h3>
      <p className="mb-4">Store owners are responsible for:</p>
      <ul className="list-disc pl-5 mb-4 space-y-1">
        <li>Providing accurate information about their stores and products</li>
        <li>
          Ensuring their product listings comply with all applicable laws and
          regulations
        </li>
        <li>
          Maintaining up-to-date store information including hours, location,
          and contact details
        </li>
        <li>Responding to user inquiries in a timely manner</li>
      </ul>

      <h3 className="text-lg font-bold mb-3">5. Limitation of Liability</h3>
      <p className="mb-4">
        In no event shall MayaBazzar or its suppliers be liable for any damages
        (including, without limitation, damages for loss of data or profit, or
        due to business interruption) arising out of the use or inability to use
        MayaBazzar's materials, even if MayaBazzar or an authorized
        representative has been notified orally or in writing of the possibility
        of such damage.
      </p>

      <h3 className="text-lg font-bold mb-3">6. Governing Law</h3>
      <p className="mb-4">
        These Terms shall be governed and construed in accordance with the laws
        of India, without regard to its conflict of law provisions.
      </p>

      <h3 className="text-lg font-bold mb-3">7. Changes to Terms</h3>
      <p className="mb-4">
        MayaBazzar reserves the right, at its sole discretion, to modify or
        replace these Terms at any time. What constitutes a material change will
        be determined at our sole discretion.
      </p>

      <h3 className="text-lg font-bold mb-3">8. Contact Information</h3>
      <p className="mb-4">
        Questions about the Terms of Service should be sent to us at
        support@mayabazzar.shop.
      </p>

      <p className="text-sm text-[#2b3939]/70 italic">
        Last Updated: March 15, 2025
      </p>
    </div>
  );

  // Privacy Policy Content
  const PrivacyPolicyContent = () => (
    <div className="prose prose-sm max-w-none text-[#2b3939]">
      <h3 className="text-lg font-bold mb-3">1. Information We Collect</h3>
      <p className="mb-4">
        MayaBazzar collects several types of information from and about users of
        our platform, including:
      </p>
      <ul className="list-disc pl-5 mb-4 space-y-1">
        <li>
          <strong>Personal information:</strong> Name, email address, phone
          number, and other identifying information when you create an account
        </li>
        <li>
          <strong>Location data:</strong> With your permission, we collect your
          precise location to help you find stores near you
        </li>
        <li>
          <strong>Usage information:</strong> How you interact with our
          platform, including search queries, viewed stores, and features used
        </li>
        <li>
          <strong>Device information:</strong> Web browser, IP address, device
          type, and operating system
        </li>
      </ul>

      <h3 className="text-lg font-bold mb-3">2. How We Use Your Information</h3>
      <p className="mb-4">We use the information we collect to:</p>
      <ul className="list-disc pl-5 mb-4 space-y-1">
        <li>Provide, maintain, and improve our platform</li>
        <li>Process transactions and send related information</li>
        <li>
          Connect you with local stores and products relevant to your interests
        </li>
        <li>
          Send notifications, updates, and marketing communications (with your
          permission)
        </li>
        <li>
          Respond to your comments, questions, and customer service requests
        </li>
        <li>
          Monitor and analyze trends, usage, and activities in connection with
          our platform
        </li>
      </ul>

      <h3 className="text-lg font-bold mb-3">3. Information Sharing</h3>
      <p className="mb-4">
        We may share your information in the following situations:
      </p>
      <ul className="list-disc pl-5 mb-4 space-y-1">
        <li>
          <strong>With store owners:</strong> When you interact with a store, we
          share necessary information to fulfill your requests
        </li>
        <li>
          <strong>With service providers:</strong> Companies that perform
          services on our behalf, such as payment processing and data analysis
        </li>
        <li>
          <strong>For legal purposes:</strong> To comply with applicable laws,
          regulations, or legal processes
        </li>
        <li>
          <strong>Business transfers:</strong> In connection with any merger,
          sale of company assets, financing, or acquisition
        </li>
      </ul>

      <h3 className="text-lg font-bold mb-3">4. Your Rights and Choices</h3>
      <p className="mb-4">
        You have several rights regarding your personal information:
      </p>
      <ul className="list-disc pl-5 mb-4 space-y-1">
        <li>
          Access and update your account information through your profile
          settings
        </li>
        <li>
          Opt-out of marketing communications through unsubscribe links or your
          account settings
        </li>
        <li>Control location data permissions through your device settings</li>
        <li>Request deletion of your personal information by contacting us</li>
      </ul>

      <h3 className="text-lg font-bold mb-3">5. Data Security</h3>
      <p className="mb-4">
        We implement appropriate technical and organizational measures to
        protect your personal information. However, no method of transmission
        over the Internet or electronic storage is 100% secure, so we cannot
        guarantee absolute security.
      </p>

      <h3 className="text-lg font-bold mb-3">6. Children's Privacy</h3>
      <p className="mb-4">
        Our platform is not intended for children under 13 years of age. We do
        not knowingly collect personal information from children under 13.
      </p>

      <h3 className="text-lg font-bold mb-3">
        7. Changes to This Privacy Policy
      </h3>
      <p className="mb-4">
        We may update our Privacy Policy from time to time. We will notify you
        of any changes by posting the new Privacy Policy on this page and
        updating the "Last Updated" date.
      </p>

      <h3 className="text-lg font-bold mb-3">8. Contact Us</h3>
      <p className="mb-4">
        If you have any questions about this Privacy Policy, please contact us
        at privacy@mayabazzar.shop.
      </p>

      <p className="text-sm text-[#2b3939]/70 italic">
        Last Updated: March 15, 2025
      </p>
    </div>
  );

  // Contact Form Component
  const ContactForm = () => (
    <div className="max-w-lg mx-auto">
      {formSubmitted ? (
        <div className="p-6 bg-[#bce5ff]/20 rounded-xl text-center">
          <div className="text-4xl mb-3">✅</div>
          <h3 className="text-xl font-bold mb-2 text-[#2b3939]">
            Message Sent Successfully!
          </h3>
          <p className="text-[#2b3939]">
            Thank you for reaching out. Our team will get back to you soon.
          </p>
        </div>
      ) : (
        <form onSubmit={handleContactSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-[#2b3939] mb-1"
            >
              Name
            </label>
            <input
              type="text"
              id="name"
              name="name"
              value={contactForm.name}
              onChange={handleContactInput}
              className={`w-full px-4 py-2 rounded-lg border ${formErrors.name ? "border-red-500" : "border-[#2b3939]/20"} focus:outline-none focus:ring-2 focus:ring-[#fdd6fd]`}
              placeholder="Your name"
            />
            {formErrors.name && (
              <p className="mt-1 text-sm text-red-500">{formErrors.name}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-[#2b3939] mb-1"
            >
              Email
            </label>
            <input
              type="email"
              id="email"
              name="email"
              value={contactForm.email}
              onChange={handleContactInput}
              className={`w-full px-4 py-2 rounded-lg border ${formErrors.email ? "border-red-500" : "border-[#2b3939]/20"} focus:outline-none focus:ring-2 focus:ring-[#fdd6fd]`}
              placeholder="your.email@example.com"
            />
            {formErrors.email && (
              <p className="mt-1 text-sm text-red-500">{formErrors.email}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="message"
              className="block text-sm font-medium text-[#2b3939] mb-1"
            >
              Message
            </label>
            <textarea
              id="message"
              name="message"
              value={contactForm.message}
              onChange={handleContactInput}
              rows="5"
              className={`w-full px-4 py-2 rounded-lg border ${formErrors.message ? "border-red-500" : "border-[#2b3939]/20"} focus:outline-none focus:ring-2 focus:ring-[#fdd6fd]`}
              placeholder="How can we help you?"
            ></textarea>
            {formErrors.message && (
              <p className="mt-1 text-sm text-red-500">{formErrors.message}</p>
            )}
          </div>

          <div className="pt-2">
            <motion.button
              type="submit"
              className="w-full bg-[#2b3939] text-[#f8f6f0] py-3 rounded-xl font-medium shadow-sm hover:bg-[#2b3939]/90 transition-all duration-300"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Send Message
            </motion.button>
          </div>
        </form>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f6f0] text-[#2b3939]">
      {/* Header */}
      <Header />

      {/* Toast notification */}
      <AnimatePresence>{toastMessage && renderToast()}</AnimatePresence>

      <motion.div
        className="flex-grow w-full px-5 sm:px-8 py-8 sm:py-12"
        initial="hidden"
        animate="visible"
        variants={containerVariants}
      >
        <div className="max-w-7xl mx-auto">
          <SignedOut>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 xl:gap-16 mb-16">
              <motion.div
                variants={itemVariants}
                className="flex flex-col justify-center"
              >
                <span className="bg-[#fdd6fd]/30 text-[#2b3939] px-4 py-1.5 rounded-full inline-flex items-center justify-center w-fit mb-6 font-medium">
                  <span className="mr-1.5">✨</span> Discover your neighborhood
                </span>
                <h1 className="text-4xl md:text-5xl xl:text-6xl font-bold mb-6 text-[#2b3939] leading-tight">
                  Find Local Stores <br />
                  Around You
                </h1>
                <p className="text-lg mb-8 text-[#2b3939]/80">
                  MayaBazzar connects you with local stores in your neighborhood
                  for the most convenient, personalized shopping experience —
                  all through a conversational interface.
                </p>

                <div className="flex flex-wrap gap-3 mb-8">
                  <motion.span
                    className="px-3 py-1.5 text-sm font-medium rounded-full bg-[#fdd6fd] text-[#2b3939]"
                    whileHover={{ y: -3, scale: 1.05 }}
                    transition={{ type: "spring", stiffness: 400, damping: 10 }}
                  >
                    Local Shopping
                  </motion.span>
                  <motion.span
                    className="px-3 py-1.5 text-sm font-medium rounded-full bg-[#bce5ff] text-[#2b3939]"
                    whileHover={{ y: -3, scale: 1.05 }}
                    transition={{ type: "spring", stiffness: 400, damping: 10 }}
                  >
                    Community-Focused
                  </motion.span>
                  <motion.span
                    className="px-3 py-1.5 text-sm font-medium rounded-full bg-[#2b3939] text-[#f8f6f0]"
                    whileHover={{ y: -3, scale: 1.05 }}
                    transition={{ type: "spring", stiffness: 400, damping: 10 }}
                  >
                    Geo-Powered
                  </motion.span>
                  <motion.span
                    className="px-3 py-1.5 text-sm font-medium rounded-full bg-[#fdd6fd] text-[#2b3939]"
                    whileHover={{ y: -3, scale: 1.05 }}
                    transition={{ type: "spring", stiffness: 400, damping: 10 }}
                  >
                    Conversational UI
                  </motion.span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <motion.button
                    className="bg-[#2b3939] hover:bg-[#2b3939]/90 text-[#f8f6f0] px-6 py-3.5 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 shadow-md hover:shadow-lg flex items-center justify-center"
                    onClick={() => navigate("/signup")}
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="mr-2">✨</span> Get Started
                  </motion.button>
                  <motion.button
                    className="bg-white hover:bg-[#f8f6f0] text-[#2b3939] px-6 py-3.5 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 border border-[#2b3939]/10 shadow-sm hover:shadow flex items-center justify-center"
                    onClick={() => setShowContactModal(true)}
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="mr-2">🙋‍♀️</span> Contact Us
                  </motion.button>
                </div>
              </motion.div>

              <motion.div
                variants={itemVariants}
                className="relative flex items-center"
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.2, duration: 0.5 }}
                  className="w-full bg-gradient-to-br from-[#fdd6fd]/30 to-[#bce5ff]/30 p-8 rounded-2xl shadow-sm"
                >
                  <h3 className="text-xl font-semibold mb-5 text-[#2b3939]">
                    Latest Updates
                  </h3>
                  <div className="space-y-5">
                    {featuredNews.map((news, index) => (
                      <motion.div
                        key={index}
                        className="bg-white p-4 rounded-xl shadow-sm border border-[#2b3939]/5"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 + index * 0.1, duration: 0.5 }}
                        whileHover={{
                          y: -5,
                          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.05)",
                        }}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-base font-medium text-[#2b3939]">
                            {news.title}
                          </h4>
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full ${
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
                        <p className="text-sm text-[#2b3939]">
                          {news.description}
                        </p>
                        <p className="text-xs mt-2 text-[#2b3939]/60 font-medium">
                          {news.date}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                  <div className="mt-5 flex justify-end">
                    <motion.button
                      className="text-[#2b3939] font-medium text-sm flex items-center px-3 py-1.5 rounded-lg hover:bg-white transition-colors"
                      whileHover={{ x: 3 }}
                    >
                      View all updates <span className="ml-1">→</span>
                    </motion.button>
                  </div>
                </motion.div>

                {/* Decorative elements */}
                <div className="absolute -top-4 -left-4 w-12 h-12 bg-[#bce5ff] rounded-full opacity-20"></div>
                <div className="absolute -bottom-6 right-10 w-20 h-20 bg-[#fdd6fd] rounded-full opacity-20"></div>
              </motion.div>
            </div>

            {/* Feature Cards section with enhanced design */}
            <motion.div variants={containerVariants} className="mb-16">
              <div className="text-center mb-10">
                <motion.h2
                  className="text-3xl font-bold mb-3 text-[#2b3939]"
                  variants={itemVariants}
                >
                  Why Choose MayaBazzar
                </motion.h2>
                <motion.p
                  className="text-lg text-[#2b3939]/80 max-w-2xl mx-auto"
                  variants={itemVariants}
                >
                  Discover local businesses and products through a seamless,
                  conversational interface
                </motion.p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                <motion.div
                  variants={itemVariants}
                  className="bg-white p-6 rounded-xl shadow-sm border border-[#2b3939]/5 hover:shadow-md transition-shadow duration-300"
                  whileHover={{
                    y: -8,
                    transition: { type: "spring", stiffness: 300 },
                  }}
                >
                  <div className="bg-[#fdd6fd]/30 w-12 h-12 rounded-lg flex items-center justify-center mb-4 text-2xl">
                    🔍
                  </div>
                  <h3 className="text-lg font-semibold mb-2 text-[#2b3939]">
                    Easy Discovery
                  </h3>
                  <p className="text-sm text-[#2b3939]/80">
                    Find the best local stores near you with our intuitive
                    location-based search system.
                  </p>
                </motion.div>

                <motion.div
                  variants={itemVariants}
                  className="bg-white p-6 rounded-xl shadow-sm border border-[#2b3939]/5 hover:shadow-md transition-shadow duration-300"
                  whileHover={{
                    y: -8,
                    transition: { type: "spring", stiffness: 300 },
                  }}
                >
                  <div className="bg-[#bce5ff]/30 w-12 h-12 rounded-lg flex items-center justify-center mb-4 text-2xl">
                    🛡️
                  </div>
                  <h3 className="text-lg font-semibold mb-2 text-[#2b3939]">
                    Trusted Reviews
                  </h3>
                  <p className="text-sm text-[#2b3939]/80">
                    Community-verified ratings and reviews to help you choose
                    the right stores and products.
                  </p>
                </motion.div>

                <motion.div
                  variants={itemVariants}
                  className="bg-white p-6 rounded-xl shadow-sm border border-[#2b3939]/5 hover:shadow-md transition-shadow duration-300"
                  whileHover={{
                    y: -8,
                    transition: { type: "spring", stiffness: 300 },
                  }}
                >
                  <div className="bg-[#fdd6fd]/30 w-12 h-12 rounded-lg flex items-center justify-center mb-4 text-2xl">
                    🌱
                  </div>
                  <h3 className="text-lg font-semibold mb-2 text-[#2b3939]">
                    Support Local
                  </h3>
                  <p className="text-sm text-[#2b3939]/80">
                    Help small businesses thrive in your community by connecting
                    directly with local store owners.
                  </p>
                </motion.div>

                <motion.div
                  variants={itemVariants}
                  className="bg-white p-6 rounded-xl shadow-sm border border-[#2b3939]/5 hover:shadow-md transition-shadow duration-300"
                  whileHover={{
                    y: -8,
                    transition: { type: "spring", stiffness: 300 },
                  }}
                >
                  <div className="bg-[#bce5ff]/30 w-12 h-12 rounded-lg flex items-center justify-center mb-4 text-2xl">
                    💬
                  </div>
                  <h3 className="text-lg font-semibold mb-2 text-[#2b3939]">
                    Chat Interface
                  </h3>
                  <p className="text-sm text-[#2b3939]/80">
                    Our conversational UI makes finding products as easy as
                    chatting with a knowledgeable friend.
                  </p>
                </motion.div>
              </div>
            </motion.div>

            {/* Login/Signup CTA with enhanced design */}
            <motion.div
              variants={containerVariants}
              className="bg-gradient-to-r from-[#2b3939] to-[#2b3939]/90 rounded-2xl p-8 shadow-md mb-16"
            >
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-center">
                <div className="lg:col-span-2">
                  <motion.h2
                    className="text-2xl sm:text-3xl font-bold mb-4 text-white"
                    variants={itemVariants}
                  >
                    Ready to explore local stores?
                  </motion.h2>
                  <motion.p
                    className="text-white/80 mb-6 max-w-xl"
                    variants={itemVariants}
                  >
                    Join MayaBazzar today to discover unique products and
                    support local businesses in your neighborhood.
                  </motion.p>
                </div>

                <motion.div
                  className="flex flex-col space-y-3"
                  variants={itemVariants}
                >
                  <motion.button
                    className="bg-[#fdd6fd] hover:bg-[#fdd6fd]/90 px-6 py-3.5 rounded-xl font-semibold text-base transition-all duration-300 shadow-md hover:shadow-lg flex items-center justify-center text-[#2b3939]"
                    onClick={() => {
                      localStorage.setItem("userRole", "user");
                      navigate("/login-customer");
                    }}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="mr-2">👤</span> Login as User
                  </motion.button>

                  <motion.button
                    className="bg-[#bce5ff] hover:bg-[#bce5ff]/90 px-6 py-3.5 rounded-xl font-semibold text-base transition-all duration-300 shadow-md hover:shadow-lg flex items-center justify-center text-[#2b3939]"
                    onClick={() => {
                      localStorage.setItem("userRole", "store_owner");
                      navigate("/login-store");
                    }}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="mr-2">🏪</span> Login as Store Owner
                  </motion.button>

                  <motion.button
                    className="bg-white hover:bg-[#f8f6f0] px-6 py-3.5 rounded-xl font-semibold text-base transition-all duration-300 shadow-md hover:shadow-lg flex items-center justify-center text-[#2b3939]"
                    onClick={() => navigate("/signup")}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="mr-2">✨</span> Sign Up
                  </motion.button>
                </motion.div>
              </div>
            </motion.div>
          </SignedOut>

          <SignedIn>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="text-center bg-white p-8 rounded-2xl shadow-sm border border-[#2b3939]/10 max-w-lg mx-auto"
            >
              <h1 className="text-3xl font-bold mb-5 text-[#2b3939]">
                Welcome Back, {user?.firstName || "Friend"}!
              </h1>
              <p className="text-lg mb-8 text-[#2b3939]">
                You're now signed in. Redirecting to your dashboard...
              </p>
              {/* Loading indicator */}
              <div className="flex justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#fdd6fd]"></div>
              </div>
            </motion.div>
          </SignedIn>
        </div>
      </motion.div>

      {/* Footer with enhanced design */}
      <footer className="mt-auto py-8 sm:py-10 border-t border-[#2b3939]/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-1">
              <div className="flex items-center mb-4">
                <span className="text-2xl mr-2">🏪</span>
                <h2 className="text-xl font-bold text-[#2b3939]">MAYABAZZAR</h2>
              </div>
              <p className="text-sm text-[#2b3939]/70 mb-4">
                Connecting you with local stores through an intuitive,
                conversational interface.
              </p>
              <div className="flex space-x-4">
                <motion.a
                  href="#"
                  className="w-8 h-8 rounded-full bg-[#2b3939]/5 flex items-center justify-center text-[#2b3939]"
                  whileHover={{ y: -3, backgroundColor: "#fdd6fd" }}
                  aria-label="Facebook"
                >
                  <svg
                    className="w-4 h-4"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z"
                      clipRule="evenodd"
                    ></path>
                  </svg>
                </motion.a>
                <motion.a
                  href="#"
                  className="w-8 h-8 rounded-full bg-[#2b3939]/5 flex items-center justify-center text-[#2b3939]"
                  whileHover={{ y: -3, backgroundColor: "#bce5ff" }}
                  aria-label="Twitter"
                >
                  <svg
                    className="w-4 h-4"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M8.29 20.251c7.547 0 11.675-6.253 11.675-11.675 0-.178 0-.355-.012-.53A8.348 8.348 0 0022 5.92a8.19 8.19 0 01-2.357.646 4.118 4.118 0 001.804-2.27 8.224 8.224 0 01-2.605.996 4.107 4.107 0 00-6.993 3.743 11.65 11.65 0 01-8.457-4.287 4.106 4.106 0 001.27 5.477A4.072 4.072 0 012.8 9.713v.052a4.105 4.105 0 003.292 4.022 4.095 4.095 0 01-1.853.07 4.108 4.108 0 003.834 2.85A8.233 8.233 0 012 18.407a11.616 11.616 0 006.29 1.84"></path>
                  </svg>
                </motion.a>
                <motion.a
                  href="#"
                  className="w-8 h-8 rounded-full bg-[#2b3939]/5 flex items-center justify-center text-[#2b3939]"
                  whileHover={{ y: -3, backgroundColor: "#fdd6fd" }}
                  aria-label="Instagram"
                >
                  <svg
                    className="w-4 h-4"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M12.315 2c2.43 0 2.784.013 3.808.06 1.064.049 1.791.218 2.427.465a4.902 4.902 0 011.772 1.153 4.902 4.902 0 011.153 1.772c.247.636.416 1.363.465 2.427.048 1.067.06 1.407.06 4.123v.08c0 2.643-.012 2.987-.06 4.043-.049 1.064-.218 1.791-.465 2.427a4.902 4.902 0 01-1.153 1.772 4.902 4.902 4.902 0 01-1.153 1.772 4.902 4.902 0 01-1.772 1.153c-.636.247-1.363.416-2.427.465-1.024.048-1.379.06-3.808.06h-.142c-2.43 0-2.784-.012-3.808-.06-1.064-.049-1.791-.218-2.427-.465a4.902 4.902 0 01-1.772-1.153 4.902 4.902 0 01-1.153-1.772c-.247-.636-.416-1.363-.465-2.427-.047-1.024-.06-1.379-.06-3.808v-.142c0-2.43.013-2.784.06-3.808.049-1.064.218-1.791.465-2.427a4.902 4.902 0 011.153-1.772A4.902 4.902 0 016.878 2.525c.636-.247 1.363-.416 2.427-.465.79-.036 1.09-.046 2.238-.05v.001zm1.553 3.776a1.28 1.28 0 10-.001 2.56 1.28 1.28 0 000-2.56zm-4.38 6.225a4.01 4.01 0 118.02 0 4.01 4.01 0 01-8.02 0zm1.363 0a2.647 2.647 0 105.294 0 2.647 2.647 0 00-5.294 0z"
                      clipRule="evenodd"
                    ></path>
                  </svg>
                </motion.a>
                <motion.a
                  href="#"
                  className="w-8 h-8 rounded-full bg-[#2b3939]/5 flex items-center justify-center text-[#2b3939]"
                  whileHover={{ y: -3, backgroundColor: "#bce5ff" }}
                  aria-label="LinkedIn"
                >
                  <svg
                    className="w-4 h-4"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M19.7 3H4.3A1.3 1.3 0 003 4.3v15.4A1.3 1.3 0 004.3 21h15.4a1.3 1.3 0 001.3-1.3V4.3A1.3 1.3 0 0019.7 3zM8.339 18.338h-2.67V9.747h2.67v8.59zM7.004 8.574a1.548 1.548 0 11-.002-3.096 1.548 1.548 0 01.002 3.096zm11.335 9.764H15.67v-4.177c0-.995-.017-2.277-1.387-2.277-1.389 0-1.601 1.086-1.601 2.207v4.247h-2.667v-8.59h2.559v1.174h.037c.356-.675 1.227-1.387 2.526-1.387 2.703 0 3.203 1.779 3.203 4.092v4.711z"></path>
                  </svg>
                </motion.a>
              </div>
            </div>

            <div className="md:col-span-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-[#2b3939] mb-4">
                    Platform
                  </h3>
                  <ul className="space-y-3">
                    <li>
                      <motion.a
                        href="#"
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        How it Works
                      </motion.a>
                    </li>
                    <li>
                      <motion.a
                        href="#"
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        Store Directory
                      </motion.a>
                    </li>
                    <li>
                      <motion.a
                        href="#"
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        Product Categories
                      </motion.a>
                    </li>
                    <li>
                      <motion.a
                        href="#"
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        For Business Owners
                      </motion.a>
                    </li>
                  </ul>
                </div>

                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-[#2b3939] mb-4">
                    Support
                  </h3>
                  <ul className="space-y-3">
                    <li>
                      <motion.a
                        href="#"
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        Help Center
                      </motion.a>
                    </li>
                    <li>
                      <motion.button
                        onClick={() => setShowContactModal(true)}
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        Contact Us
                      </motion.button>
                    </li>
                    <li>
                      <motion.a
                        href="#"
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        FAQ
                      </motion.a>
                    </li>
                  </ul>
                </div>

                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-[#2b3939] mb-4">
                    Legal
                  </h3>
                  <ul className="space-y-3">
                    <li>
                      <motion.button
                        onClick={() => setShowTermsModal(true)}
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        Terms of Service
                      </motion.button>
                    </li>
                    <li>
                      <motion.button
                        onClick={() => setShowPrivacyModal(true)}
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        Privacy Policy
                      </motion.button>
                    </li>
                    <li>
                      <motion.a
                        href="#"
                        className="text-sm text-[#2b3939]/70 hover:text-[#2b3939]"
                        whileHover={{ x: 3 }}
                      >
                        Cookie Policy
                      </motion.a>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#2b3939]/10 flex flex-col md:flex-row justify-between items-center">
            <p className="text-[#2b3939]/70 text-sm mb-4 md:mb-0">
              © 2025 MayaBazzar — Created by Saif Mahammed, Founder of
              Nocturnix Technologies Private Limited
            </p>
            <p className="text-[#2b3939]/70 text-sm">
              Designed for a world-class user experience
            </p>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <AnimatePresence>
        {showPrivacyModal && (
          <Modal
            isOpen={showPrivacyModal}
            onClose={() => setShowPrivacyModal(false)}
            title="Privacy Policy"
          >
            <PrivacyPolicyContent />
          </Modal>
        )}

        {showTermsModal && (
          <Modal
            isOpen={showTermsModal}
            onClose={() => setShowTermsModal(false)}
            title="Terms of Service"
          >
            <TermsOfServiceContent />
          </Modal>
        )}

        {showContactModal && (
          <Modal
            isOpen={showContactModal}
            onClose={() => setShowContactModal(false)}
            title="Contact Us"
            maxWidth="max-w-xl"
          >
            <div className="text-center mb-6">
              <p className="text-[#2b3939]/80">
                Have questions or feedback? Our team is here to help. Fill out
                the form below and we'll get back to you as soon as possible.
              </p>
            </div>
            <ContactForm />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
};

export default App;
