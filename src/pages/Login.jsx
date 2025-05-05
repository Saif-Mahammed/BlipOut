// Updated Login.jsx for MayaBazzar with enhanced UI and consistent color palette
import React, { useState, useEffect } from "react";
import { SignIn, useAuth, useUser } from "@clerk/clerk-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

const Login = ({ role: initialRole }) => {
  const [role, setRole] = useState(initialRole || null);
  const navigate = useNavigate();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const [isProcessing, setIsProcessing] = useState(false);

  // Define the design system colors based on our palette
  const colors = {
    background: "bg-[#f8f6f0]",
    bgLight: "bg-white",
    text: "text-[#2b3939]",
    textDark: "text-[#060808]",
    accent: "bg-[#2b3939]",
    accentHover: "hover:bg-[#1e2a2a]",
    accentText: "text-[#f8f6f0]",
    accentPink: "bg-[#fdd6fd]",
    accentPinkHover: "hover:bg-[#fdd6fd]/90",
    accentBlue: "bg-[#bce5ff]",
    accentBlueHover: "hover:bg-[#bce5ff]/90",
    textMuted: "text-[#2b3939]/70",
    textSubtle: "text-[#2b3939]/50",
    border: "border-[#2b3939]/10",
  };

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
    hidden: { y: 20, opacity: 0 },
    visible: { y: 0, opacity: 1, transition: { ease: "easeOut" } },
  };

  const buttonVariants = {
    hover: {
      scale: 1.02,
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.08)",
      transition: { duration: 0.2 },
    },
    tap: { scale: 0.98 },
  };

  // Redirect if already signed in
  useEffect(() => {
    if (isSignedIn) {
      // First check if the user has a role in Clerk metadata
      const userRole =
        user?.publicMetadata?.role ||
        localStorage.getItem("userRole") ||
        "user";

      // Clean up role naming to be consistent
      const redirectPath =
        userRole === "storeowner" || userRole === "store_owner"
          ? "/store-dashboard"
          : "/user-dashboard";

      navigate(redirectPath);
    }
  }, [isSignedIn, navigate, user]);

  const handleRoleSelection = (selectedRole) => {
    setRole(selectedRole);
    // Store role in localStorage
    localStorage.setItem("userRole", selectedRole);
  };

  const handleSignInComplete = () => {
    setIsProcessing(true);

    try {
      // Get the role we saved during role selection
      const userRole = localStorage.getItem("userRole") || "user";
      const redirectPath =
        userRole === "storeowner" ? "/store-dashboard" : "/user-dashboard";

      // Add a small delay to ensure metadata is processed
      setTimeout(() => {
        navigate(redirectPath);
      }, 500);
    } catch (error) {
      console.error("Error during login completion:", error);
      setIsProcessing(false);
    }
  };

  // Map role for UI display purposes
  const getDisplayRole = () => {
    if (!role) return null;
    return role === "storeowner" ? "Store Owner" : "User";
  };

  const displayRole = getDisplayRole();

  return (
    <motion.div
      className={`min-h-screen flex items-center justify-center ${colors.background} ${colors.text} p-4 sm:p-6`}
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      <motion.div className="w-full max-w-md mx-auto" variants={itemVariants}>
        {/* Header with Logo */}
        <motion.div className="text-center mb-8" variants={itemVariants}>
          <div className="flex items-center justify-center mb-4">
            <span className="text-4xl mr-2">🏪</span>
            <h1 className={`text-3xl font-bold ${colors.text}`}>MayaBazzar</h1>
          </div>
          <h2
            className={`text-2xl font-bold mb-2 ${colors.text}`}
          >
            Welcome Back
          </h2>
          <p className={`${colors.textMuted} text-base max-w-xs mx-auto`}>
            Continue your productive journey discovering local stores
          </p>
        </motion.div>

        {!displayRole ? (
          <motion.div
            className={`${colors.bgLight} p-8 rounded-2xl shadow-md border ${colors.border}`}
            variants={itemVariants}
          >
            <h3
              className={`text-xl font-semibold text-center mb-6 ${colors.text}`}
            >
              Continue as:
            </h3>

            <div className="space-y-4">
              <motion.button
                className={`w-full p-4 ${colors.accentPink} ${colors.accentPinkHover} rounded-xl font-medium text-lg transition-all duration-300 shadow-sm flex items-center justify-center ${colors.textDark}`}
                onClick={() => handleRoleSelection("user")}
                variants={buttonVariants}
                whileHover="hover"
                whileTap="tap"
              >
                <span className="text-2xl mr-3">👤</span>
                Login as User
              </motion.button>

              <motion.button
                className={`w-full p-4 ${colors.accentBlue} ${colors.accentBlueHover} rounded-xl font-medium text-lg transition-all duration-300 shadow-sm flex items-center justify-center ${colors.textDark}`}
                onClick={() => handleRoleSelection("storeowner")}
                variants={buttonVariants}
                whileHover="hover"
                whileTap="tap"
              >
                <span className="text-2xl mr-3">🏪</span>
                Login as Store Owner
              </motion.button>
            </div>

            <motion.div
              className={`mt-8 text-center text-sm ${colors.textSubtle}`}
              variants={itemVariants}
            >
              Don't have an account?{" "}
              <button
                onClick={() => navigate("/signup")}
                className={`${colors.text} font-medium hover:underline`}
              >
                Create account
              </button>
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            className={`${colors.bgLight} p-8 rounded-2xl shadow-md border ${colors.border}`}
            variants={itemVariants}
          >
            <div className="flex justify-between items-center mb-6">
              <h3 className={`text-xl font-semibold ${colors.text}`}>
                Login as {displayRole}
              </h3>
              <span className="text-2xl">
                {role === "storeowner" ? "🏪" : "👤"}
              </span>
            </div>

            <SignIn
              afterSignInUrl={null}
              redirectUrl={null}
              signUpUrl="/signup"
              appearance={{
                elements: {
                  formButtonPrimary: role === "storeowner" 
                    ? `${colors.accentBlue} ${colors.textDark} font-medium hover:shadow-md` 
                    : `${colors.accentPink} ${colors.textDark} font-medium hover:shadow-md`,
                  rootBox: "w-full mx-auto",
                  card: "bg-transparent shadow-none",
                  headerTitle: `${colors.text} text-xl font-bold mb-4`,
                  headerSubtitle: `${colors.textMuted} text-base mb-6`,
                  formFieldLabel: `${colors.textMuted} text-sm font-medium`,
                  formFieldInput: `bg-[#f8f6f0] ${colors.textDark} ${colors.border} rounded-xl p-3 border shadow-sm focus:ring-2 focus:ring-[#fdd6fd]/50 focus:border-[#fdd6fd]`,
                  footerActionLink: `${colors.text} hover:underline font-medium`,
                  footerActionText: "text-sm",
                },
              }}
              afterSignInCallback={handleSignInComplete}
            />

            {isProcessing && (
              <div className={`mt-4 text-center ${colors.textMuted}`}>
                <div
                  className={`animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-[#2b3939] mx-auto`}
                ></div>
                <p className="mt-2 text-sm">Logging you in...</p>
              </div>
            )}

            <motion.button
              onClick={() => setRole(null)}
              className={`mt-6 w-full px-4 py-3 ${colors.accent} ${colors.accentText} rounded-xl transition-all duration-300 flex items-center justify-center text-base shadow-sm hover:opacity-90`}
              variants={buttonVariants}
              whileHover="hover"
              whileTap="tap"
            >
              <span className="mr-2">←</span> Back to selection
            </motion.button>
          </motion.div>
        )}

        {/* Footer */}
        <motion.div
          className={`mt-8 text-center text-sm ${colors.textMuted} font-medium`}
          variants={itemVariants}
        >
          &copy; 2025 MayaBazzar | Created by Saif Mahammed
        </motion.div>
      </motion.div>
    </motion.div>
  );
};

export default Login;
