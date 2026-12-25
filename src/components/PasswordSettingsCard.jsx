import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Eye, EyeOff, RotateCcw, ShieldCheck } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { Btn } from "@/components/Primitives";

const inputCls = "h-11 w-full rounded-xl border border-[#BCC5C2] bg-[#E8ECEB]/60 px-3.5 pr-10 text-base text-[#22252A] outline-none focus:border-[#E59500] focus:bg-[#F7F8F7] focus:ring-2 focus:ring-[#E59500]/20 sm:text-sm";

function validatePassword(pw) {
  if (pw.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Z]/.test(pw)) return "Include at least one uppercase letter.";
  if (!/[0-9]/.test(pw)) return "Include at least one number.";
  return null;
}

export default function PasswordSettingsCard({ user }) {
  const [status, setStatus] = useState({ loading: true, hasPassword: false, phone: user?.phone || "", email: user?.email || "" });
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);

  // Reset password via OTP flow
  const [resetOpen, setResetOpen] = useState(false);
  const [resetPhone, setResetPhone] = useState(user?.phone || "");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api.passwordStatus()
      .then((res) => {
        if (!active) return;
        setStatus({
          loading: false,
          hasPassword: Boolean(res?.hasPassword),
          phone: res?.phone || user?.phone || "",
          email: res?.email || user?.email || "",
        });
        if (res?.phone) setResetPhone(res.phone);
      })
      .catch(() => {
        if (active) setStatus((s) => ({ ...s, loading: false }));
      });
    return () => { active = false; };
  }, [user?.phone, user?.email]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (status.hasPassword && !currentPassword) {
      toast.error("Enter your current password.");
      return;
    }
    const policyErr = validatePassword(newPassword);
    if (policyErr) {
      toast.error(policyErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.savePassword({
        ...(status.hasPassword ? { currentPassword } : {}),
        newPassword,
      });
      setStatus((s) => ({ ...s, hasPassword: Boolean(res?.hasPassword ?? true) }));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success(res?.message || (status.hasPassword ? "Password changed." : "Password set."));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetOtp = async () => {
    if (resetBusy) return;
    if (!resetPhone || resetPhone.replace(/\D/g, "").length < 10) {
      toast.error("Enter your registered 10-digit phone number.");
      return;
    }
    setResetBusy(true);
    try {
      const res = await api.forgotPassword({ phone: resetPhone.trim() });
      setOtpSent(true);
      toast.success(res?.message || "If this phone is registered, an OTP has been sent.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (resetBusy) return;
    if (!/^\d{6}$/.test(otp.trim())) {
      toast.error("Enter the 6-digit OTP.");
      return;
    }
    const policyErr = validatePassword(resetPasswordVal);
    if (policyErr) {
      toast.error(policyErr);
      return;
    }
    setResetBusy(true);
    try {
      const res = await api.resetPassword({
        phone: resetPhone.trim(),
        otp: otp.trim(),
        newPassword: resetPasswordVal,
      });
      setStatus((s) => ({ ...s, hasPassword: true }));
      setOtp("");
      setOtpSent(false);
      setResetPasswordVal("");
      setResetOpen(false);
      toast.success(res?.message || "Password reset successfully.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setResetBusy(false);
    }
  };

  const title = status.hasPassword ? "Change password" : "Set password";

  return (
    <section
      data-testid="password-settings-card"
      className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#22252A]">
          <KeyRound className="h-4 w-4 text-[#4E5659]" />
          <span>{title}</span>
        </div>
        <span
          data-testid="password-status-badge"
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            status.hasPassword
              ? "bg-[#E8ECEB] text-[#2E7D4F] ring-1 ring-[#B7D4C3]"
              : "bg-[#FDF3DC] text-[#7A4E00] ring-1 ring-[#F0CE86]"
          }`}
        >
          {status.hasPassword && <ShieldCheck className="h-3 w-3" />}
          {status.loading ? "Checking…" : status.hasPassword ? "Password active" : "Not set"}
        </span>
      </div>

      <p className="mt-1.5 text-xs leading-5 text-[#6D7578]">
        {status.hasPassword
          ? `Sign in anytime with ${status.email || "your email"} and password. Update it below or reset via OTP.`
          : "Set a password so you can sign in with email and password without waiting for an OTP."}
      </p>

      <form onSubmit={handleSave} className="mt-4 space-y-3">
        {status.hasPassword && (
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6D7578]">Current password</span>
            <div className="relative">
              <input
                type={showCurrent ? "text" : "password"}
                autoComplete="current-password"
                data-testid="current-password-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? "Hide current password" : "Show current password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6D7578] hover:text-[#22252A]"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6D7578]">New password</span>
            <div className="relative">
              <input
                type={showNew ? "text" : "password"}
                autoComplete="new-password"
                data-testid="new-password-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, 1 capital, 1 number"
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? "Hide new password" : "Show new password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6D7578] hover:text-[#22252A]"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6D7578]">Confirm new password</span>
            <input
              type={showNew ? "text" : "password"}
              autoComplete="new-password"
              data-testid="confirm-password-input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="h-11 w-full rounded-xl border border-[#BCC5C2] bg-[#E8ECEB]/60 px-3.5 text-base text-[#22252A] outline-none focus:border-[#E59500] focus:bg-[#F7F8F7] focus:ring-2 focus:ring-[#E59500]/20 sm:text-sm"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {status.hasPassword ? (
            <button
              type="button"
              data-testid="toggle-reset-password-btn"
              onClick={() => setResetOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C98200] underline underline-offset-4 hover:text-[#7A4E00]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetOpen ? "Hide reset password" : "Reset password with OTP"}
            </button>
          ) : (
            <span className="text-[11px] text-[#6D7578]">8+ chars · 1 uppercase · 1 number</span>
          )}
          <Btn
            type="submit"
            data-testid="save-password-btn"
            disabled={busy || status.loading || !newPassword || !confirmPassword}
            className="h-11 w-full px-5 sm:w-auto"
          >
            <KeyRound className="h-4 w-4" />
            {busy ? "Saving…" : title}
          </Btn>
        </div>
      </form>

      {resetOpen && (
        <form
          onSubmit={handleConfirmReset}
          data-testid="reset-password-panel"
          className="mt-4 space-y-3 rounded-xl border border-[#F0CE86] bg-[#FDF3DC]/70 p-4"
        >
          <p className="text-xs font-semibold text-[#573700]">Reset password with phone OTP</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="tel"
              value={resetPhone}
              onChange={(e) => setResetPhone(e.target.value)}
              placeholder="+91 9876543210"
              className="h-11 flex-1 rounded-xl border border-[#F0CE86] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#E59500]"
            />
            <Btn
              type="button"
              variant="secondary"
              disabled={resetBusy}
              onClick={handleSendResetOtp}
              className="h-11 shrink-0"
            >
              {resetBusy && !otpSent ? "Sending…" : otpSent ? "Resend OTP" : "Send reset OTP"}
            </Btn>
          </div>
          {otpSent && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6-digit OTP"
                className="h-11 rounded-xl border border-[#F0CE86] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#E59500]"
              />
              <input
                type="password"
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                placeholder="New password"
                className="h-11 rounded-xl border border-[#F0CE86] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#E59500]"
              />
              <Btn type="submit" disabled={resetBusy} className="h-11 sm:col-span-2">
                {resetBusy ? "Resetting…" : "Confirm password reset"}
              </Btn>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
