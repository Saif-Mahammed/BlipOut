// Enhanced Signup.jsx with improved design and consistent color palette
import { SignUp, useSignUp } from "@clerk/clerk-react";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

const Signup = () => {
  const { signUp, isLoaded, setActive } = useSignUp();
  const navigate = useNavigate();
  const [role, setRole] = useState("user");
  const [isProcessing, setIsProcessing] = useState(false);
  const [signupStep, setSignupStep] = useState(1); // 1: role selection, 2: signup form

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
    userSelected: "bg-[#fdd6fd]/20 ring-2 ring-[#fdd6fd]",
    userHover: "hover:bg-[#fdd6fd]/10",
    storeSelected: "bg-[#bce5ff]/20 ring-2 ring-[#bce5ff]",
    storeHover: "hover:bg-[#bce5ff]/10",
  };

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

  const buttonVariants = {
    hover: {
      scale: 1.03,
      boxShadow:
        "0 10px 15px -3px rgba(0, 0, 0, 0.2), 0 4px 6px -2px rgba(0, 0, 0, 0.1)",
    },
    tap: { scale: 0.98 },
  };

  // Set the role in localStorage as soon as it changes
  useEffect(() => {
    localStorage.setItem("userRole", role);
  }, [role]);

  const handleRoleSelection = (selectedRole) => {
    setRole(selectedRole);
    setSignupStep(2);
  };

  const handleComplete = async () => {
    if (!isLoaded || !signUp.createdSessionId) return;

    try {
      setIsProcessing(true);

      // Update the user metadata with the selected role
      await signUp.update({
        publicMetadata: { role },
      });

      // Store role in localStorage for backup
      localStorage.setItem("userRole", role);

      // Activate the session
      await setActive({ session: signUp.createdSessionId });

      // Redirect based on role
      if (role === "storeowner") {
        navigate("/store-dashboard");
      } else {
        navigate("/user-dashboard");
      }
    } catch (error) {
      console.error("Error during signup completion:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  // Benefits data for each user type
  const userBenefits = [
    "Discover local stores nearby",
    "Real-time store information",
    "Save favorite stores",
    "Secure browsing experience",
  ];

  const storeownerBenefits = [
    "Manage your store profile",
    "Maximize store visibility",
    "Access to customer analytics",
    "Update offerings in real-time",
  ];

  return (
    <motion.div
      className={`flex items-center justify-center min-h-screen ${colors.background} ${colors.text} p-4 py-6 sm:py-8`}
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      <motion.div className="w-full max-w-lg mx-auto" variants={itemVariants}>
        {/* Header with Logo */}
        <motion.div
          className="text-center mb-8"
          variants={itemVariants}
        >
          <div className="flex items-center justify-center mb-4">
            <span className="text-4xl mr-2">🏪</span>
            <h1
              className={`text-3xl font-bold ${colors.text}`}
            >
              MayaBazzar
            </h1>
          </div>
          <h2
            className={`text-2xl font-bold mb-2 ${colors.text}`}
          >
            Create Your Account
          </h2>
          <p
            className={`${colors.textMuted} max-w-md mx-auto text-base`}
          >
            Join our community of local stores and shoppers
          </p>
        </motion.div>

        <motion.div
          className={`${colors.bgLight} p-8 rounded-2xl shadow-md border ${colors.border}`}
          variants={itemVariants}
        >
          {signupStep === 1 ? (
            <motion.div variants={itemVariants}>
              <h3
                className={`text-xl font-semibold text-center mb-6 ${colors.text}`}
              >
                Sign up as:
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <motion.div
                  className={`p-6 rounded-xl cursor-pointer transition-all ${
                    role === "user"
                      ? colors.userSelected
                      : colors.userHover
                  } border ${colors.border}`}
                  onClick={() => setRole("user")}
                  whileHover={{ scale: 1.02 }}
                >
                  <div className="text-3xl mb-4 flex justify-center">
                    👤
                  </div>
                  <h4
                    className={`text-lg font-semibold text-center mb-3 ${colors.text}`}
                  >
                    User
                  </h4>
                  <ul
                    className={`space-y-3 text-sm ${colors.textMuted}`}
                  >
                    {userBenefits.map((benefit, index) => (
                      <li key={index} className="flex items-start">
                        <span
                          className={`text-[#2b3939] mr-2 flex-shrink-0`}
                        >
                          ✓
                        </span>
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>

                <motion.div
                  className={`p-6 rounded-xl cursor-pointer transition-all ${
                    role === "storeowner"
                      ? colors.storeSelected
                      : colors.storeHover
                  } border ${colors.border}`}
                  onClick={() => setRole("storeowner")}
                  whileHover={{ scale: 1.02 }}
                >
                  <div className="text-3xl mb-4 flex justify-center">
                    🏪
                  </div>
                  <h4
                    className={`text-lg font-semibold text-center mb-3 ${colors.text}`}
                  >
                    Store Owner
                  </h4>
                  <ul
                    className={`space-y-3 text-sm ${colors.textMuted}`}
                  >
                    {storeownerBenefits.map((benefit, index) => (
                      <li key={index} className="flex items-start">
                        <span
                          className={`text-[#2b3939] mr-2 flex-shrink-0`}
                        >
                          ✓
                        </span>
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </div>

              <motion.button
                className={`mt-8 w-full p-4 rounded-xl font-semibold text-lg transition-all duration-300 shadow-md ${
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
              <div className="flex justify-between items-center mb-6">
                <h3
                  className={`text-xl font-semibold ${colors.text}`}
                >
                  Sign up as {role === "storeowner" ? "Store Owner" : "User"}
                </h3>
                <span className="text-2xl">
                  {role === "storeowner" ? "🏪" : "👤"}
                </span>
              </div>

              <div className="clerk-form-container">
                <SignUp
                  afterSignUpUrl={null}
                  signUpCallback={handleComplete}
                  appearance={{
                    elements: {
                      formButtonPrimary:
                        role === "storeowner"
                          ? `${colors.accentBlue} ${colors.textDark} font-medium hover:shadow-md`
                          : `${colors.accentPink} ${colors.textDark} font-medium hover:shadow-md`,
                      rootBox: "w-full mx-auto",
                      card: "bg-transparent shadow-none",
                      headerTitle: `${colors.text} text-xl font-bold mb-4`,
                      headerSubtitle: `${colors.textMuted} text-base mb-6`,
                      formFieldLabel: `${colors.textMuted} text-sm font-medium`,
                      formFieldInput: `bg-[#f8f6f0] ${colors.textDark} ${colors.border} rounded-xl p-3 border shadow-sm focus:ring-2 focus:ring-[#fdd6fd]/50 focus:border-[#fdd6fd]`,
                      footerActionLink: `${colors.text} hover:underline font-medium`,
                      formFieldInputShowPasswordButton: `py-2 px-3 ${colors.textMuted}`,
                      formFieldInputShowPasswordIcon: `w-5 h-5 ${colors.text}`,
                      identityPreview: `bg-[#f8f6f0] ${colors.border} rounded-xl p-3`,
                      identityPreviewText: `${colors.text} text-base`,
                      identityPreviewEditButton: `${colors.text} hover:underline ml-2 text-sm`,
                      formField: "mb-5",
                      form: "space-y-3",
                    },
                  }}
                />
              </div>

              {isProcessing && (
                <div className={`mt-4 text-center ${colors.textMuted}`}>
                  <div
                    className={`animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-[#2b3939] mx-auto`}
                  ></div>
                  <p className="mt-2 text-sm">Setting up your account...</p>
                </div>
              )}

              <motion.button
                onClick={() => setSignupStep(1)}
                className={`mt-6 w-full px-4 py-3 ${colors.accent} ${colors.accentText} rounded-xl transition-all duration-300 flex items-center justify-center text-base shadow-sm hover:opacity-90`}
                variants={buttonVariants}
                whileHover="hover"
                whileTap="tap"
              >
                <span className="mr-2">←</span> Back to role selection
              </motion.button>
            </motion.div>
          )}

          <motion.div
            className={`mt-6 text-center text-sm ${colors.textSubtle}`}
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

// Add custom CSS for better form spacing
const customStyles = `
/* CSS to add in your global CSS file or as a style tag */
.clerk-form-container .cl-rootBox,
.clerk-form-container .cl-card {
  width: 100% !important;
  max-width: 100% !important;
}

.clerk-form-container .cl-formField {
  margin-bottom: 14px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-formField {
    margin-bottom: 16px !important;
  }
}

.clerk-form-container .cl-formButtonPrimary {
  padding: 8px 16px !important;
  height: auto !important;
  font-size: 14px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-formButtonPrimary {
    padding: 10px 16px !important;
    font-size: 16px !important;
  }
}

.clerk-form-container .cl-footerActionLink {
  margin: 6px 0 !important;
  font-size: 14px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-footerActionLink {
    margin: 8px 0 !important;
  }
}

.clerk-form-container .cl-identityPreview {
  margin-bottom: 14px !important;
  padding: 6px 10px !important;
}

@media (min-width: 640px) {
  .clerk-form-container .cl-identityPreview {
    margin-bottom: 16px !important;
    padding: 8px 12px !important;
  }
}
`;

export default Signup;
