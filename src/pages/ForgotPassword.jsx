import { useState } from "react";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { forgotPassword, resetPassword } from "@/lib/api";
import { AuthShell } from "@/components/brand/AuthShell";
import { OtpInput, PhoneInput } from "@/components/auth/PhoneOtpFields";
import { toE164IndiaPhone } from "@/components/auth/phone-utils";
import { useToast } from "@/components/toast-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROUTES } from "@/lib/app-config";
import { getFriendlyErrorMessage } from "@/lib/error-utils";

function isStrongPassword(password) {
  return password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password);
}

export default function ForgotPassword() {
  const { tx } = useAutoTranslate();

  const navigate = useNavigate();
  const { showToast } = useToast();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState("");
  const otpValue = otp.join("");

  async function handleSendOtp(event) {
    event.preventDefault();
    setError("");
    const normalizedPhone = toE164IndiaPhone(phone);
    if (!normalizedPhone) {
      setError("Enter the WhatsApp phone number on your BlipOut account.");
      return;
    }

    setIsLoading(true);
    try {
      await forgotPassword({ phone: normalizedPhone });
      setOtpSent(true);
      setOtp(["", "", "", "", "", ""]);
      showToast({
        type: "success",
        message: "If this phone number is registered, a WhatsApp OTP has been sent.",
      });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, "Could not send OTP. Please try again."));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResetPassword(event) {
    event.preventDefault();
    setError("");
    const normalizedPhone = toE164IndiaPhone(phone);
    if (!normalizedPhone || otpValue.length !== 6) {
      setError("Enter your phone number and the 6-digit WhatsApp OTP.");
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setError("Password must be at least 8 characters and include one uppercase letter and one number.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      await resetPassword({
        phone: normalizedPhone,
        otp: otpValue,
        newPassword,
      });
      showToast({ type: "success", message: "Password updated. You can now log in." });
      window.setTimeout(() => navigate(ROUTES.LOGIN_CUSTOMER), 1200);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, "OTP expired or invalid. Please request a new code."));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Password help"
      title="Reset with your phone."
      description="Use the WhatsApp number on your BlipOut account. We will send a 6-digit OTP."
      panelLabel="Account recovery"
      panelTitle="Phone-only password reset."
      panelBody="The OTP expires quickly and can be used once to create a new password."
      supportCards={[]}
    >
      <form
        onSubmit={otpSent ? handleResetPassword : handleSendOtp}
        className="mx-auto w-full max-w-md rounded-[2rem] border border-[#131b2e]/8 bg-white p-6 shadow-[0_24px_60px_rgba(30,22,51,0.08)]"
      >
        <img
          src="/blipout-logo-mark.jpg"
          alt="BlipOut logo"
          className="mx-auto h-14 w-14 rounded-2xl object-cover"
        />
        <h2 className="mt-5 text-center text-2xl font-bold text-[#131b2e]">
          Forgot password?
        </h2>
        <p className="mt-2 text-center text-sm leading-6 text-[#464555]">
          Reset using your WhatsApp phone number only.
        </p>

        <div className="mt-6">
          <PhoneInput value={phone} onChange={setPhone} />
        </div>

        {otpSent ? (
          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <Label>{tx("WhatsApp OTP")}</Label>
              <OtpInput value={otp} onChange={setOtp} disabled={isLoading} />
            </div>
            <PasswordField
              id="forgot-new-password"
              label="New password"
              value={newPassword}
              onChange={setNewPassword}
              showPassword={showPassword}
              setShowPassword={setShowPassword}
            />
            <PasswordField
              id="forgot-confirm-password"
              label="Confirm password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              showPassword={showPassword}
              setShowPassword={setShowPassword}
            />
          </div>
        ) : null}

        {error ? (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          disabled={isLoading}
          className="mt-5 w-full rounded-2xl bg-[#4f46e5] text-white hover:bg-[#3525cd]"
        >
          {isLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          {isLoading ? "Please wait..." : otpSent ? "Update Password" : "Send WhatsApp OTP"}
        </Button>
        {otpSent ? (
          <button
            type="button"
            onClick={handleSendOtp}
            disabled={isLoading}
            className="mt-3 w-full rounded-2xl border border-[#4f46e5]/15 px-4 py-2 text-sm font-semibold text-[#4f46e5]"
          >
            Send a new OTP
          </button>
        ) : null}
        <Link
          to={ROUTES.LOGIN_CUSTOMER}
          className="mt-4 block text-center text-sm font-semibold text-[#4f46e5]"
        >
          Back to sign in
        </Link>
      </form>
    </AuthShell>
  );
}

function PasswordField({ id, label, value, onChange, showPassword, setShowPassword }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="pr-12"
          required
        />
        <button
          type="button"
          onClick={() => setShowPassword((current) => !current)}
          className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-[#464555] hover:bg-[#e2e7ff]"
          aria-label={showPassword ? "Hide password" : "Show password"}
        >
          {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}
