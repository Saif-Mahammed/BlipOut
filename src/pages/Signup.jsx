// Enhanced Signup.jsx with premium design and consistent color palette
import { SignUp, useSignUp, useAuth } from "@clerk/clerk-react";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

const Signup = () => {
  const { signUp, isLoaded, setActive } = useSignUp();
  const { isSignedIn } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState("user");
  const [isProcessing, setIsProcessing] = useState(false);
  const [signupStep, setSignupStep] = useState(1); // 1: role selection, 2: signup form
  const [showSuccess, setShowSuccess] = useState(false);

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
    card: "bg-white shadow-md border border-[#2b3939]/10 rounded-xl",
    userSelected:
      "bg-gradient-to-br from-[#fdd6fd]/20 to-[#fdd6fd]/40 ring-2 ring-[#fdd6fd]",
    userHover: "hover:bg-[#fdd6fd]/10",
    storeSelected:
      "bg-gradient-to-br from-[#bce5ff]/20 to-[#bce5ff]/40 ring-2 ring-[#bce5ff]",
    storeHover: "hover:bg-[#bce5ff]/10",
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
  };

  const buttonVariants = {
    hover: {
      scale: 1.02,
      boxShadow:
        "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
    },
    tap: { scale: 0.98 },
  };

  const cardVariants = {
    hover: {
      y: -5,
      boxShadow:
        "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 15,
      },
    },
  };

  // Set the role in localStorage as soon as it changes
  useEffect(() => {
    localStorage.setItem("userRole", role);
  }, [role]);
  
  // Redirect if already signed in
  useEffect(() => {
    if (isSignedIn) {
      const userRole = localStorage.getItem("userRole") || "user";
      const redirectPath = userRole === "storeowner" || userRole === "store_owner" 
        ? "/store-dashboard" 
        : "/user-dashboard";
      
      navigate(redirectPath);
    }
  }, [isSignedIn, navigate]);

  const handleRoleSelection = (selectedRole) => {
    setRole(selectedRole);
    setSignupStep(2);
  };

  const handleComplete = async (signUpComplete) => {
    if (!isLoaded) return;
    
    try {
      setIsProcessing(true);
      
      // If we have the signup object with completed data
      if (signUpComplete?.createdSessionId) {
        // Update the user metadata with the selected role
        await signUp.update({
          publicMetadata: { role },
        });
        
        // Store role in localStorage for backup
        localStorage.setItem("userRole", role);
        localStorage.setItem("isSignedIn", "true");
        
        // Show success state
        setShowSuccess(true);
        
        // Wait 2 seconds then activate session
        // The redirect will be handled by App.jsx after authentication is complete
        setTimeout(async () => {
          try {
            // Activate the session
            await setActive({ session: signUpComplete.createdSessionId });
            
            // Navigate to the appropriate dashboard
            const redirectPath = role === "storeowner" ? "/store-dashboard" : "/user-dashboard";
            navigate(redirectPath);
          } catch (err) {
            console.error("Error activating session:", err);
            // If there's an error, we need to redirect manually
            const redirectPath = role === "storeowner" ? "/store-dashboard" : "/user-dashboard";
            navigate(redirectPath);
          }
        }, 2000);
      }
    } catch (error) {
      console.error("Error during signup completion:", error);
      setIsProcessing(false);
    }
  };

  // Benefits data for each user type
  const userBenefits = [
    {
      icon: "🔍",
      title: "Discover Stores",
      desc: "Find perfect local stores near you",
    },
    {
      icon: "🔔",
      title: "Real-Time Updates",
      desc: "Get notified about new items",
    },
    {
      icon: "⭐",
      title: "Favorites",
      desc: "Save and organize your favorite stores",
    },
    {
      icon: "🔒",
      title: "Secure Experience",
      desc: "Your data is always protected",
    },
  ];

  const storeownerBenefits = [
    {
      icon: "📊",
      title: "Store Management",
      desc: "Complete control of your store profile",
    },
    {
      icon: "📱",
      title: "Visibility",
      desc: "Increase your store's online presence",
    },
    {
      icon: "📈",
      title: "Analytics",
      desc: "Track customer engagement and growth",
    },
    {
      icon: "⚡",
      title: "Real-Time Updates",
      desc: "Update offerings instantly",
    },
  ];

  return (
    <div
      className={`min-h-screen ${colors.background} ${colors.text} overflow-hidden relative`}
    >
      {/* Background elements - Made responsive */}
      <div className="absolute top-5 sm:top-10 left-5 sm:left-10 w-40 sm:w-64 h-40 sm:h-64 bg-[#fdd6fd]/20 rounded-full filter blur-3xl opacity-60"></div>
      <div className="absolute bottom-5 sm:bottom-10 right-5 sm:right-10 w-60 sm:w-96 h-60 sm:h-96 bg-[#bce5ff]/20 rounded-full filter blur-3xl opacity-70"></div>

      <motion.div
        className="flex items-center justify-center min-h-screen p-3 sm:p-4 md:p-6 relative z-10"
        initial="hidden"
        animate="visible"
        variants={containerVariants}
      >
        <motion.div className="w-full max-w-xl mx-auto" variants={itemVariants}>
          {/* Header with Logo - Made responsive */}
          <motion.div className="text-center mb-5 sm:mb-8" variants={itemVariants}>
            <motion.div
              className="flex items-center justify-center mb-3 sm:mb-4"
              whileHover={{ scale: 1.05 }}
              transition={{ type: "spring", stiffness: 400, damping: 10 }}
            >
              <span className="text-3xl sm:text-4xl mr-2 filter drop-shadow-md">🏪</span>
              <h1
                className={`text-2xl sm:text-3xl font-bold ${colors.text} tracking-tight`}
              >
                MAYABAZZAR
              </h1>
            </motion.div>
            <h2
              className={`text-xl sm:text-2xl md:text-3xl font-bold mb-1 sm:mb-2 ${colors.text} tracking-tight`}
            >
              Create Your Account
            </h2>
            <p className={`${colors.textMuted} text-sm sm:text-base max-w-md mx-auto`}>
              Join our community of local stores and shoppers
            </p>
          </motion.div>

          <AnimatePresence mode="wait">
            {showSuccess ? (
              <motion.div
                className={`${colors.bgLight} p-5 sm:p-8 rounded-2xl shadow-md border ${colors.border} text-center`}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: "spring", stiffness: 300, damping: 20 }}
              >
                <div className="w-16 h-16 sm:w-20 sm:h-20 bg-[#bce5ff]/30 rounded-full flex items-center justify-center mx-auto mb-4 sm:mb-6">
                  <span className="text-3xl sm:text-4xl">✅</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4">Account Created!</h3>
                <p className="text-sm sm:text-base mb-4 sm:mb-6 text-[#2b3939]/70">
                  Welcome to MayaBazzar! Redirecting you to your dashboard...
                </p>
                <div className="w-12 sm:w-16 h-1 bg-[#fdd6fd] mx-auto rounded-full"></div>
              </motion.div>
            ) : (
              <motion.div
                className={`${colors.bgLight} p-5 sm:p-6 md:p-8 rounded-2xl shadow-md border ${colors.border} backdrop-blur-sm bg-white/90`}
                variants={itemVariants}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                key={signupStep}
              >
                {signupStep === 1 ? (
                  <motion.div variants={itemVariants}>
                    <div className="flex items-center justify-between mb-4 sm:mb-6">
                      <h3 className={`text-lg sm:text-xl font-semibold ${colors.text}`}>
                        Choose your account type
                      </h3>
                      <span className="text-xs font-medium px-2 sm:px-3 py-0.5 sm:py-1 rounded-full bg-[#2b3939]/5">
                        Step 1 of 2
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-5 sm:mb-8">
                      <motion.div
                        className={`p-4 sm:p-6 rounded-xl cursor-pointer transition-all ${
                          role === "user"
                            ? colors.userSelected
                            : colors.userHover
                        } border ${colors.border}`}
                        onClick={() => setRole("user")}
                        whileHover={cardVariants.hover}
                        variants={itemVariants}
                      >
                        <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-[#fdd6fd]/30 flex items-center justify-center mx-auto mb-3 sm:mb-4 text-2xl sm:text-3xl">
                          👤
                        </div>
                        <h4
                          className={`text-base sm:text-lg font-semibold text-center mb-2 sm:mb-3 ${colors.text}`}
                        >
                          User
                        </h4>
                        <ul className={`space-y-2 sm:space-y-3 text-xs sm:text-sm ${colors.textMuted}`}>
                          {userBenefits.map((benefit, index) => (
                            <li key={index} className="flex items-center">
                              <span className="mr-2 w-5 h-5 sm:w-6 sm:h-6 flex-shrink-0 bg-[#fdd6fd]/30 rounded-full flex items-center justify-center text-xs">
                                {benefit.icon}
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="font-medium block text-[#2b3939] truncate">
                                  {benefit.title}
                                </span>
                                <span className="text-xs text-[#2b3939]/60 truncate inline-block max-w-full">
                                  {benefit.desc}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </motion.div>

                      <motion.div
                        className={`p-4 sm:p-6 rounded-xl cursor-pointer transition-all ${
                          role === "storeowner"
                            ? colors.storeSelected
                            : colors.storeHover
                        } border ${colors.border}`}
                        onClick={() => setRole("storeowner")}
                        whileHover={cardVariants.hover}
                        variants={itemVariants}
                      >
                        <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-[#bce5ff]/30 flex items-center justify-center mx-auto mb-3 sm:mb-4 text-2xl sm:text-3xl">
                          🏪
                        </div>
                        <h4
                          className={`text-base sm:text-lg font-semibold text-center mb-2 sm:mb-3 ${colors.text}`}
                        >
                          Store Owner
                        </h4>
                        <ul className={`space-y-2 sm:space-y-3 text-xs sm:text-sm ${colors.textMuted}`}>
                          {storeownerBenefits.map((benefit, index) => (
                            <li key={index} className="flex items-center">
                              <span className="mr-2 w-5 h-5 sm:w-6 sm:h-6 flex-shrink-0 bg-[#bce5ff]/30 rounded-full flex items-center justify-center text-xs">
                                {benefit.icon}
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="font-medium block text-[#2b3939] truncate">
                                  {benefit.title}
                                </span>
                                <span className="text-xs text-[#2b3939]/60 truncate inline-block max-w-full">
                                  {benefit.desc}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </motion.div>
                    </div>

                    <motion.button
                      className={`w-full p-3 sm:p-4 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 shadow-md ${
                        role === "user"
                          ? `${colors.accentPink} ${colors.textDark}`
                          : `${colors.accentBlue} ${colors.textDark}`
                      }`}
                      onClick={() => handleRoleSelection(role)}
                      variants={buttonVariants}
                      whileHover="hover"
                      whileTap="tap"
                    >
                      Continue as {role === "user" ? "User" : "Store Owner"}
                    </motion.button>
                  </motion.div>
                ) : (
                  <motion.div variants={itemVariants}>
                    <div className="flex justify-between items-center mb-4 sm:mb-6">
                      <h3 className={`text-lg sm:text-xl font-semibold ${colors.text}`}>
                        Sign up as{" "}
                        {role === "storeowner" ? "Store Owner" : "User"}
                      </h3>
                      <div className="flex items-center">
                        <span className="text-xs font-medium px-2 sm:px-3 py-0.5 sm:py-1 rounded-full bg-[#2b3939]/5 mr-2">
                          Step 2 of 2
                        </span>
                        <span
                          className={`text-xl sm:text-2xl ${role === "storeowner" ? "bg-[#bce5ff]/20" : "bg-[#fdd6fd]/20"} w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center`}
                        >
                          {role === "storeowner" ? "🏪" : "👤"}
                        </span>
                      </div>
                    </div>

                    <div className="clerk-form-container">
                      <SignUp
                        afterSignUpUrl={null}
                        redirectUrl={null}
                        signUpCallback={handleComplete}
                        routing="path"
                        path="/signup"
                        appearance={{
                          elements: {
                            formButtonPrimary:
                              role === "storeowner"
                                ? `${colors.accentBlue} ${colors.textDark} font-medium hover:opacity-90 shadow-sm rounded-xl transition-all duration-300`
                                : `${colors.accentPink} ${colors.textDark} font-medium hover:opacity-90 shadow-sm rounded-xl transition-all duration-300`,
                            rootBox: "w-full mx-auto",
                            card: "bg-transparent shadow-none",
                            headerTitle: `${colors.text} text-lg sm:text-xl font-bold mb-3 sm:mb-4 hidden`,
                            headerSubtitle: `${colors.textMuted} text-sm sm:text-base mb-4 sm:mb-6 hidden`,
                            formFieldLabel: `${colors.textMuted} text-xs sm:text-sm font-medium`,
                            formFieldInput: `bg-[#f8f6f0] ${colors.textDark} ${colors.border} rounded-xl p-2 sm:p-3 border shadow-sm focus:ring-2 focus:ring-[${role === "storeowner" ? "#bce5ff" : "#fdd6fd"}]/50 focus:border-[${role === "storeowner" ? "#bce5ff" : "#fdd6fd"}]`,
                            footerActionLink: `${colors.text} hover:underline font-medium`,
                            formFieldInputShowPasswordButton: `py-1 sm:py-2 px-2 sm:px-3 ${colors.textMuted}`,
                            formFieldInputShowPasswordIcon: `w-4 h-4 sm:w-5 sm:h-5 ${colors.text}`,
                            identityPreview: `bg-[#f8f6f0] ${colors.border} rounded-xl p-2 sm:p-3`,
                            identityPreviewText: `${colors.text} text-sm sm:text-base`,
                            identityPreviewEditButton: `${colors.text} hover:underline ml-1 sm:ml-2 text-xs sm:text-sm`,
                            formField: "mb-3 sm:mb-5", 
                            form: "space-y-2 sm:space-y-3",
                            alert: `${role === "storeowner" ? "bg-[#bce5ff]/10" : "bg-[#fdd6fd]/10"} ${colors.textDark} border-0 rounded-lg`,
                            formHeaderTitle: `${colors.text} text-base sm:text-lg font-semibold mb-1`,
                            formHeaderSubtitle: `${colors.textMuted} text-xs sm:text-sm mb-3 sm:mb-4`,
                            socialButtonsBlockButton:
                              "shadow-sm hover:shadow-md transition-all duration-200 border border-gray-200 hover:border-gray-300",
                            socialButtonsBlockButtonText: `${colors.text} text-sm font-medium`,
                            dividerLine: `bg-[#2b3939]/10`,
                            dividerText: `${colors.textMuted} text-xs sm:text-sm`,
                            formResendCodeLink: `${colors.text} hover:underline font-medium text-xs sm:text-sm`,
                            formFieldWarningText: "text-amber-500 text-xs sm:text-sm mt-1",
                            formFieldErrorText: "text-rose-500 text-xs sm:text-sm mt-1",
                            formFieldSuccessText:
                              "text-emerald-500 text-xs sm:text-sm mt-1",
                            formButtonReset: `${colors.textMuted} hover:${colors.text} font-medium text-xs sm:text-sm hover:underline`,
                          },
                        }}
                      />
                    </div>

                    {isProcessing && (
                      <div className={`mt-3 sm:mt-4 text-center ${colors.textMuted}`}>
                        <div
                          className={`animate-spin rounded-full h-5 w-5 sm:h-6 sm:w-6 border-t-2 border-b-2 ${role === "storeowner" ? "border-[#bce5ff]" : "border-[#fdd6fd]"} mx-auto`}
                        ></div>
                        <p className="mt-1 sm:mt-2 text-xs sm:text-sm">
                          Setting up your account...
                        </p>
                      </div>
                    )}

                    <motion.button
                      onClick={() => setSignupStep(1)}
                      className={`mt-4 sm:mt-6 w-full px-3 sm:px-4 py-2 sm:py-3 bg-[#2b3939]/5 hover:bg-[#2b3939]/10 text-[#2b3939] rounded-xl transition-all duration-300 flex items-center justify-center text-sm sm:text-base`}
                      variants={buttonVariants}
                      whileHover="hover"
                      whileTap="tap"
                      disabled={isProcessing}
                    >
                      <span className="mr-2">←</span> Back to role selection
                    </motion.button>
                  </motion.div>
                )}

                <motion.div
                  className={`mt-4 sm:mt-6 text-center text-xs sm:text-sm ${colors.textSubtle}`}
                  variants={itemVariants}
                >
                  Already have an account?{" "}
                  <button
                    onClick={() => navigate("/")}
                    className={`${colors.text} font-medium hover:underline`}
                  >
                    Sign in
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer */}
          <motion.div
            className={`mt-5 sm:mt-8 text-center text-xs sm:text-sm ${colors.textMuted} font-medium`}
            variants={itemVariants}
          >
            &copy; 2025 MayaBazzar | Created by Saif Mahammed
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
};

// Add custom CSS for better form spacing and mobile responsiveness
const customStyles = `
/* CSS to add in your global CSS file or as a style tag */
.clerk-form-container .cl-rootBox,
.clerk-form-container .cl-card {
  width: 100% !important;
  max-width: 100% !important;
}

.clerk-form-container .cl-formField {
  margin-bottom: 12px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-formField {
    margin-bottom: 16px !important;
  }
}

@media (min-width: 768px) {
  .clerk-form-container .cl-formField {
    margin-bottom: 18px !important;
  }
}

.clerk-form-container .cl-formButtonPrimary {
  padding: 8px 14px !important;
  height: auto !important;
  font-size: 14px !important;
  position: relative;
  overflow: hidden;
  min-height: 40px !important;
}

.clerk-form-container .cl-formButtonPrimary::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 100%;
  background-color: rgba(255, 255, 255, 0.1);
  transition: width 0.3s ease;
}

.clerk-form-container .cl-formButtonPrimary:hover::after {
  width: 100%;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-formButtonPrimary {
    padding: 10px 16px !important;
    font-size: 15px !important;
    min-height: 44px !important;
  }
}

@media (min-width: 768px) {
  .clerk-form-container .cl-formButtonPrimary {
    padding: 12px 16px !important;
    font-size: 16px !important;
    min-height: 48px !important;
  }
}

.clerk-form-container .cl-footerActionLink {
  margin: 6px 0 !important;
  font-size: 12px !important;
  position: relative;
}

.clerk-form-container .cl-footerActionLink::after {
  content: '';
  position: absolute;
  bottom: -2px;
  left: 0;
  width: 0;
  height: 1px;
  background-color: currentColor;
  transition: width 0.3s ease;
}

.clerk-form-container .cl-footerActionLink:hover::after {
  width: 100%;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-footerActionLink {
    margin: 8px 0 !important;
    font-size: 14px !important;
  }
}

.clerk-form-container .cl-identityPreview {
  margin-bottom: 12px !important;
  padding: 6px 10px !important;
  transition: all 0.2s ease;
  font-size: 14px !important;
}

.clerk-form-container .cl-identityPreview:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
}

@media (min-width: 640px) {
  .clerk-form-container .cl-identityPreview {
    margin-bottom: 16px !important;
    padding: 8px 12px !important;
    font-size: 15px !important;
  }
}

@media (min-width: 768px) {
  .clerk-form-container .cl-identityPreview {
    margin-bottom: 18px !important;
    padding: 10px 14px !important;
    font-size: 16px !important;
  }
}

.clerk-form-container .cl-formFieldInput {
  transition: all 0.2s ease;
  font-size: 14px !important;
  padding: 8px 12px !important;
  min-height: 40px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-formFieldInput {
    font-size: 15px !important;
    padding: 10px 14px !important;
    min-height: 44px !important;
  }
}

.clerk-form-container .cl-formFieldInput:focus {
  transform: translateY(-1px);
}

.clerk-form-container .cl-formFieldLabel {
  font-size: 12px !important;
  margin-bottom: 4px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-formFieldLabel {
    font-size: 14px !important;
    margin-bottom: 6px !important;
  }
}

.clerk-form-container .cl-socialButtonsBlockButton {
  transition: all 0.2s ease;
  font-size: 13px !important;
  padding: 8px 12px !important;
  min-height: 40px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-socialButtonsBlockButton {
    font-size: 14px !important;
    padding: 10px 14px !important;
    min-height: 44px !important;
  }
}

.clerk-form-container .cl-socialButtonsBlockButton:hover {
  transform: translateY(-2px);
}

.clerk-form-container .cl-dividerText {
  font-size: 12px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-dividerText {
    font-size: 14px !important;
  }
}

.clerk-form-container .cl-formHeaderTitle {
  font-size: 15px !important;
  margin-bottom: 4px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-formHeaderTitle {
    font-size: 16px !important;
    margin-bottom: 6px !important;
  }
}

.clerk-form-container .cl-formHeaderSubtitle {
  font-size: 12px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-formHeaderSubtitle {
    font-size: 14px !important;
  }
}

/* Fix for small mobile screens */
@media (max-width: 359px) {
  .clerk-form-container .cl-socialButtonsBlockButton {
    padding: 6px 8px !important;
    font-size: 12px !important;
  }
  
  .clerk-form-container .cl-socialButtonsBlockButtonText {
    font-size: 12px !important;
  }
  
  .clerk-form-container .cl-socialButtonsBlockButtonIcon {
    width: 16px !important;
    height: 16px !important;
    margin-right: 6px !important;
  }
  
  .clerk-form-container .cl-identityPreview {
    font-size: 12px !important;
    padding: 4px 8px !important;
  }
  
  .clerk-form-container .cl-identityPreviewText {
    font-size: 12px !important;
  }
  
  .clerk-form-container .cl-identityPreviewEditButton {
    font-size: 11px !important;
  }
}

/* Creating a pulse animation for the button */
@keyframes pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(253, 214, 253, 0.4);
  }
  70% {
    box-shadow: 0 0 0 8px rgba(253, 214, 253, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(253, 214, 253, 0);
  }
}

.clerk-form-container .cl-formButtonPrimary:focus {
  animation: pulse 1.5s infinite;
}

/* Ensure UI is usable on very small screens */
@media (max-width: 320px) {
  .clerk-form-container {
    padding: 0 !important;
    margin: 0 !important;
  }
  
  .clerk-form-container .cl-card {
    padding: 0 !important;
  }
  
  .clerk-form-container .cl-main {
    padding: 0 !important;
  }
  
  .clerk-form-container .cl-identityPreview {
    padding: 4px 6px !important;
    margin-bottom: 8px !important;
  }
}

/* Fix for iPhone 5 and other small devices */
@media screen and (max-width: 320px) {
  .clerk-form-container .cl-formButtonPrimary {
    font-size: 12px !important;
    padding: 6px 10px !important;
    min-height: 36px !important;
  }
  
  .clerk-form-container .cl-formFieldInput {
    font-size: 12px !important;
    padding: 6px 10px !important;
    min-height: 36px !important;
  }
  
  .clerk-form-container .cl-identityPreviewText {
    font-size: 11px !important;
  }
  
  .clerk-form-container .cl-identityPreviewEditButton {
    font-size: 10px !important;
  }
}`;

export default Signup;