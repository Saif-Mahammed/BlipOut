import { useState } from "react";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { resetPassword } from "@/lib/api";
import { AuthShell } from "@/components/brand/AuthShell";
import { useToast } from "@/components/toast-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROUTES } from "@/lib/app-config";
import { getFriendlyErrorMessage } from "@/lib/error-utils";

export default function ResetPassword() {
  const { tx } = useAutoTranslate();

  const navigate = useNavigate();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!token) {
      setError("This reset link is missing its token.");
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
      await resetPassword(token, newPassword);
      showToast({ type: "success", message: "Password updated. You can now log in." });
      window.setTimeout(() => navigate(ROUTES.LOGIN_CUSTOMER), 2000);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, "This reset link is invalid or has expired."));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="New password"
      title="Choose a new password."
      description="Create a secure password, then sign back in to your BlipOut account."
      panelLabel="Account recovery"
      panelTitle="Finish your reset."
      panelBody="Use at least eight characters. The reset link works once."
      supportCards={[]}
    >
      <form
        onSubmit={handleSubmit}
        className="mx-auto w-full max-w-md rounded-[2rem] border border-[#131b2e]/8 bg-white p-6 shadow-[0_24px_60px_rgba(30,22,51,0.08)]"
      >
        <img
          src="/blipout-logo-mark.jpg"
          alt="BlipOut logo"
          className="mx-auto h-14 w-14 rounded-2xl object-cover"
        />
        <h2 className="mt-5 text-center text-2xl font-bold text-[#131b2e]">
          {tx("Reset password")}
        </h2>
        <div className="mt-6 space-y-4">
          <PasswordField
            id="new-password"
            label="New password"
            value={newPassword}
            onChange={setNewPassword}
            showPassword={showPassword}
            setShowPassword={setShowPassword}
          />
          <PasswordStrength password={newPassword} />
          <PasswordField
            id="confirm-password"
            label="Confirm password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            showPassword={showPassword}
            setShowPassword={setShowPassword}
          />
        </div>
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
          {isLoading ? tx("Please wait...") : tx("Update Password")}
        </Button>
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

function isStrongPassword(password) {
  return password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password);
}

function PasswordStrength({ password }) {
  const hasUpper = /[A-Z]/.test(password);
  const hasNum = /[0-9]/.test(password);
  const long = password.length >= 8;
  const score = !password ? 0 : long && hasUpper && hasNum ? 3 : long ? 2 : 1;
  const label = ["", "Weak", "Fair", "Strong"][score];
  const color = ["", "bg-red-500", "bg-amber-400", "bg-green-500"][score];
  if (!password) return null;
  return (
    <div className="mt-2">
      <div className="flex gap-1">
        {[1, 2, 3].map((i) => (
          <div key={i} className={`h-1 flex-1 rounded-full ${i <= score ? color : "bg-gray-200"}`} />
        ))}
      </div>
      <p className="mt-1 text-xs text-[#464555]">{label}</p>
    </div>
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
